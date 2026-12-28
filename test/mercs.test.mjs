// Mercenary camp from 16 Nov 2026: a new headliner each day, three regular tiles, one group per lord per day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim } from "../tools/load-sim.mjs";

const sim = loadSim();
const J = v => JSON.parse(JSON.stringify(v));
const roster = (dayNo, resting = {}) => J(sim.run(`mercRoster(${dayNo}, id => (${JSON.stringify(resting)})[id] || 0)`));

test("the camp gets a stronger headliner each day, and yesterday's headliner joins the regular tiles", () => {
  assert.equal(roster(3).head, null);
  const heads = [4, 5, 6, 7].map(d => roster(d).head);
  assert.deepEqual(heads, ["troll", "necro", "ogre", "warhost"]);
  const mins = heads.map(h => sim.run(`MERCS["${h}"].min`));
  assert.deepEqual(mins, [...mins].sort((a, b) => a - b));
  assert.deepEqual(roster(4).tiles, ["elves", "orcs", "centaur"]);
  assert.deepEqual(roster(5).tiles, ["troll", "elves", "orcs"]);
  assert.deepEqual(roster(7).tiles, ["ogre", "necro", "troll"]);
  [4, 5, 6, 7].forEach(d => { assert.equal(roster(d).tiles.length, 3); assert.ok(!roster(d).tiles.includes(roster(d).head)); });
});

test("resting groups move to the end of the tiles and can't be bid on", () => {
  const r = roster(6, { necro: 1 });
  assert.deepEqual(r.tiles, ["troll", "elves", "orcs"]);
  const r2 = roster(5, { troll: 2, elves: 1, orcs: 1, centaur: 2 });
  assert.equal(r2.tiles.length, 3); assert.deepEqual(r2.open, ["necro"]);
});

test("a lord wins at most one group a day; proxy bidding charges min when uncontested or 25g above 2nd highest", () => {
  const plans = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 700, day: "D" }, elves: { gold: 300, day: "D" } } },
    { pid: "b", name: "B", castle: [14, 14], pieces: [], bids: { troll: { gold: 200, day: "D" }, elves: { gold: 260, day: "D" } } },
  ];
  sim.context.__p = plans;
  const res = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  // a wins troll against b (700 vs 200) -> pays 225g (475g returned); a is then skipped on elves so b is lone bidder -> pays min (65g)
  assert.equal(res.hires.troll.pid, "a");
  assert.equal(res.hires.troll.gold, 225);
  assert.equal(res.hires.troll.maxBid, 700);
  assert.equal(res.hires.elves.pid, "b");
  assert.equal(res.hires.elves.gold, sim.run(`MERCS.elves.min`));
});

test("proxy bidding caps winning price at winner's max bid, handles 4-way wars, and breaks ties by highest rank", () => {
  const plans = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 210, day: "D" } } },
    { pid: "b", name: "B", castle: [14, 14], pieces: [], bids: { troll: { gold: 200, day: "D" } } },
  ];
  sim.context.__p = plans;
  const tight = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(tight.hires.troll.pid, "a");
  assert.equal(tight.hires.troll.gold, 210, "never pays more than own max bid");

  sim.context.__p = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 100, day: "D" } } },
    { pid: "b", name: "B", castle: [14, 2], pieces: [], bids: { troll: { gold: 700, day: "D" } } },
    { pid: "c", name: "C", castle: [2, 14], pieces: [], bids: { troll: { gold: 200, day: "D" } } },
    { pid: "d", name: "D", castle: [14, 14], pieces: [], bids: { troll: { gold: 350, day: "D" } } },
  ];
  const four = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(four.hires.troll.pid, "b");
  assert.equal(four.hires.troll.gold, 375, "winner pays 2nd highest (350) + 25 = 375");
  assert.equal(four.hires.troll.bidders, 4);

  sim.context.__p = [
    { pid: "a", name: "A", rank: 4, level: 5, castle: [2, 2], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
    { pid: "b", name: "B", rank: 1, level: 3, castle: [14, 2], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
    { pid: "c", name: "C", rank: 2, level: 8, castle: [2, 14], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
  ];
  const tied = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(tied.hires.troll.pid, "a", "equal max bids go to lowest-ranked underdog (rank 4)");
  assert.equal(tied.hires.troll.gold, 250, "tie pays the tied max bid");
  assert.equal(tied.hires.troll.tied, true, "tied flag triggers merc speech bubble");
});

test("rejects below-min, wrong-day, resting, and off-camp bids", () => {
  sim.context.__p = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 69, day: "D" } } },
    { pid: "b", name: "B", castle: [14, 2], pieces: [], bids: { troll: { gold: 500, day: "OLD" } } },
    { pid: "c", name: "C", castle: [2, 14], pieces: [], bids: { elves: { gold: 300, day: "D" } } },
    { pid: "d", name: "D", castle: [14, 14], pieces: [], bids: { warhost: { gold: 500, day: "D" } } },
  ];
  const res = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: id => id === "elves" ? 2 : 0 })`));
  assert.deepEqual(res.hires, {}, "all invalid/negative bids must be rejected");
});

test("mercenary HP is balanced across single and multi-unit bands and min prices are reduced to 25%", () => {
  assert.equal(sim.run(`UNITS.trollw.hp`), 1200);
  assert.equal(sim.run(`UNITS.orc.hp`), 550);
  assert.equal(sim.run(`UNITS.centaur.hp`), 560);
  assert.equal(sim.run(`UNITS.delf.hp`), 380);
  assert.equal(sim.run(`UNITS.ogre2.hp`), 1100);
  assert.equal(sim.run(`UNITS.necro2.hp`), 440);
  assert.equal(sim.run(`UNITS.skel2.hp`), 220);
  assert.equal(sim.run(`MERCS.troll.min`), 70);
  assert.equal(sim.run(`MERCS.warhost.min`), 100);
});

test("groups that are not in today's camp can't be hired", () => {
  sim.context.__p = [{ pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { ogre: { gold: 400, day: "D" } } }];
  const res = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.deepEqual(res.hires, {});
});

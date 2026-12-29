// Deployment changes are atomic even when a full field leaves no room for a reserve soldier.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim } from "../tools/load-sim.mjs";

function army() {
  const game = loadSim({ strict: true });
  game.run(`
    const layout = seatLayout(4, true);
    N = layout.N; CASTLE = layout.castles[0];
    zoneSet = zoneFor(CASTLE, N, layout.castles, true);
    const wallRefAt = () => null;
    const S = { place: {}, uorders: {}, castle: 2, wavesOpen: 2, owned: Array.from({ length: 8 }, (_, i) => ({ id: "u" + i, type: "footman" })) };
    ensureGarrison();
    const keys = [...zoneSet];
    for (let i = 0; i < FIELD_MAX; i++) S.place[keys[i]] = "u" + i;
    S.garrison[0].slots[0] = "u6"; S.garrison[1].slots[0] = "u7";
  `);
  return game;
}
function refused(game, expr) {
  const before = game.run("JSON.stringify(S)");
  assert.ok(game.run(expr), expr + " should report a reason");
  assert.equal(game.run("JSON.stringify(S)"), before, expr + " must leave both soldiers where they were");
}
test("two occupied waves exchange soldiers without granting a seventh field place", () => {
  const game = army();
  assert.equal(game.run('assignWave("u6", 1, 0)'), null);
  assert.equal(game.run('soldierLocation("u7")'), "w:0:0");
  assert.equal(game.run('soldierLocation("u6")'), "w:1:0");
  assert.equal(game.run("formationIssue()"), null);
  for (const move of ['deployUnit("u7")', 'moveSoldier("u7", "f:" + keys[8])',
    'assignWave("u0", 2, 0)', 'assignWave("u0", 0, 3)', 'assignWave("u0", 0, -1)']) refused(game, move);
  assert.equal(game.run('reserveUnit("u7")'), null, "reserve does not consume a field place");
  assert.equal(game.run("fieldCount()"), 6);
  assert.equal(game.run("reserveCount()"), 1);
  assert.equal(game.run("formationIssue()"), null);
  refused(game, 'deployUnit("u7")');
  assert.equal(game.run('assignWave("u7", 0, 0); formationIssue()'), null);
});

test("all combinations of field, reserve and wave swaps preserve positions and supply", () => {
  const game = army();
  game.run('reserveUnit("u1"); reserveUnit("u2")');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const a = game.run(`soldierLocation("u${i}")`), b = game.run(`soldierLocation("u${j}")`);
    const command = `moveSoldier("u${i}", "swap:u${j}")`;
    if (i !== j && a === "res" && b === "res") { refused(game, command); continue; }
    assert.equal(game.run(command), null);
    assert.equal(game.run(`soldierLocation("u${i}")`), b);
    assert.equal(game.run(`soldierLocation("u${j}")`), a);
    assert.equal(game.run("formationIssue()"), null);
    assert.equal(game.run("fieldCount()"), 4);
    assert.equal(game.run("reserveCount()"), 2);
    assert.equal(game.run("Object.values(S.place).length"), 4);
  }
});

test("ground traps stay put through moves and swaps, and cannot share with another trap or tower", () => {
  const game = army();
  game.run(`S.traps = [{ id: "pit", type: "spike" }, { id: "net", type: "snare" }, { id: "tower", type: "tower" }]`);
  assert.equal(game.run('placeOnMap("pit", keys[0])'), null);
  assert.equal(game.run('moveSoldier("u0", "swap:u1")'), null);
  assert.equal(game.run('placedAt("pit") === placedAt("u1")'), true);
  refused(game, 'placeOnMap("net", keys[0])');
  refused(game, 'placeOnMap("u0", keys[0])');
  assert.equal(game.run('reserveUnit("u1")'), null);
  refused(game, 'placeOnMap("tower", keys[0])');
  assert.equal(game.run('placeOnMap("tower", keys[8])'), null);
  refused(game, 'placeOnMap("pit", keys[8])');
  assert.equal(game.run('placeOnMap("u1", keys[0])'), null);
  assert.equal(game.run('placedAt("pit") === keys[0] && placedAt("u1") === keys[0] && fieldCount() === FIELD_MAX'), true);
  game.run("S.locked = true");
  refused(game, 'placeOnMap("pit", keys[1])');
});

test("walls and towers stay fixed after first placement while traps can relocate", () => {
  const game = army();
  game.run(`
    S.traps = [{ id: "tower", type: "tower", tk: "towerS" }, { id: "pit", type: "spike" }];
    S.walls = [{ id: "wall", dir: "h" }];
    S.place[keys[6]] = "wall";
  `);
  assert.equal(game.run('placeOnMap("tower", keys[7])'), null);
  for (const id of ["wall", "tower"]) {
    assert.equal(game.run(`canPlaceOnTile("${id}", keys[8])`), false);
    refused(game, `placeOnMap("${id}", keys[8])`);
  }
  assert.equal(game.run('placeOnMap("pit", keys[0])'), null);
  assert.equal(game.run('placeOnMap("pit", keys[8])'), null);
  assert.equal(game.run('placedAt("pit") === keys[8] && placedAt("u0") === keys[0]'), true);
});

test("captain clears when moved off-field, rejects engines, unavailable tiles and sealed moves", () => {
  const game = army();
  game.run('S.captain = "u0"; S.owned[7].type = "ram"');
  assert.equal(game.run("captainId()"), "u0");
  assert.equal(game.run('assignWave("u0", 1, 0)'), null);
  assert.equal(game.run("S.captain"), null);
  game.run('S.captain = "u7"');
  assert.equal(game.run("captainId()"), null);
  game.run('S.captain = "u6"');
  assert.equal(game.run('moveSoldier("u6", "swap:u1")'), null);
  assert.equal(game.run("captainId()"), "u6");
  assert.equal(game.run('reserveUnit("u6")'), null);
  assert.equal(game.run("S.captain"), null);
  refused(game, 'moveSoldier("u6", "f:" + keys[2])');
  refused(game, 'moveSoldier("u6", "f:-2,0")');
  game.run("S.locked = true");
  for (const expr of ['assignWave("u1", 0, 0)', 'reserveUnit("u4")', 'deployUnit("u6")']) refused(game, expr);
});

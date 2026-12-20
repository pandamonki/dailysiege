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
    CENTRE = (N - 1) / 2;
    const RIVALS = layout.castles.slice(1).map(pos => ({ pos }));
    const S = { place: {}, uorders: {}, wavesOpen: 2, owned: Array.from({ length: 8 }, (_, i) => ({ id: "u" + i, type: "footman" })) };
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
  assert.equal(game.run("JSON.stringify(S)"), before, expr + " must leave the plan unchanged");
}
test("two occupied waves exchange soldiers without granting a seventh field place", () => {
  const game = army();
  assert.equal(game.run('assignWave("u6", 1, 0)'), null);
  assert.equal(game.run('soldierLocation("u7")'), "w:0:0");
  assert.equal(game.run('soldierLocation("u6")'), "w:1:0");
  assert.equal(game.run("formationIssue()"), null);
  for (const move of ['deployUnit("u7")', 'reserveUnit("u7")', 'moveSoldier("u7", "f:" + keys[8])',
    'assignWave("u0", 2, 0)', 'assignWave("u0", 0, 3)', 'assignWave("u0", 0, -1)']) refused(game, move);
  game.run('S.garrison[0].slots[0] = null');
  assert.ok(game.run("formationIssue()"));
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
    assert.equal(game.run("fieldCount()"), 6);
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

test("a wall move checks the new route without its old tile and joins its new neighbours", () => {
  const game = army();
  game.run(`
    // Two gaps through the trees. A wall can switch gaps but cannot close the last one.
    N = 11; CENTRE = 5; CASTLE = [1, 5]; RIVALS.length = 0;
    treeTile = (r, c) => r === 3 && c !== 4 && c !== 6;
    zoneSet = new Set(["3,4", "3,6", "4,6", "4,7", "4,8"]);
    S.place = { "3,4": "first", "4,7": "second" };
    S.walls = [{ id: "first", dir: "h", boughtDay: "1" }, { id: "second", dir: "h", boughtDay: "2" }];
    S.traps = [{ id: "pit", type: "spike", tile: "4,8" }];
  `);
  assert.equal(game.run('placeOnMap("second", "3,6")'), game.run("NO_BLOCK"));
  refused(game, 'placeOnMap("second", "3,6")');
  refused(game, 'placeOnMap("second", "4,8")');
  refused(game, 'placeOnMap("sold", "4,6")');
  assert.equal(game.run('placeOnMap("first", "3,6")'), null);
  assert.equal(game.run('placeOnMap("second", "4,6")'), null);
  assert.equal(game.run('S.walls.every(w => w.dir === "v") && !S.place["3,4"] && !S.place["4,7"]'), true);
  game.run("S.locked = true");
  refused(game, 'placeOnMap("first", "3,4")');
});

test("a guard swap preserves the role and rejects engines, unavailable tiles and sealed moves", () => {
  const game = army();
  game.run('S.uorders.u0 = "guard"; S.owned[7].type = "ram"');
  refused(game, 'assignWave("u0", 1, 0)');
  refused(game, 'moveSoldier("u7", "swap:u0")');
  assert.equal(game.run('moveSoldier("u6", "swap:u0")'), null);
  assert.equal(game.run("S.uorders.u6"), "guard");
  assert.equal(game.run("S.uorders.u0"), undefined);
  assert.equal(game.run('reserveUnit("u6")'), null);
  assert.equal(game.run("S.uorders.u6"), undefined);
  refused(game, 'moveSoldier("u6", "f:" + keys[1])');
  refused(game, 'moveSoldier("u6", "f:-2,0")');
  game.run("S.locked = true");
  for (const expr of ['assignWave("u1", 0, 0)', 'reserveUnit("u4")', 'deployUnit("u6")']) refused(game, expr);
});

// End-to-end test of the hosted game against the Firebase emulators, driven through real browsers:
// three accounts sign in, register, the war begins, they seal orders, and none can read another's
// private state or today's orders.   npm run test:e2e
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

let pw; try { pw = createRequire(import.meta.url)("playwright"); } catch { pw = createRequire("/")("playwright"); }
const BASE = "http://127.0.0.1:5000/", AUTH = "http://127.0.0.1:9099", PROJECT = "demo-dailysiege";
let browser; const P = {}; // pages by name
const WAIT = { timeout: 30000 };

// Run the real published stream on every device. Shorten only its remaining
// window in the emulator so tests can also exercise the next planning day.
async function watchStream(pages, day, join) {
  const windows = await Promise.all(pages.map(async p => {
    await p.waitForFunction(day => replay?.stream && replay.day === day, day, WAIT);
    const controls = await p.locator(":is(button,input,select,[data-act]):visible").evaluateAll(els =>
      els.filter(el => !el.closest("#ud")).map(el => el.closest("#rbar") ? el.id : el.closest(".zoom") ? el.dataset.act : el.outerHTML).sort());
    assert.deepEqual(controls, ["rauto", "stream-back", "stream-forward", "stream-jump", "stream-leave", "stream-play", "stream-seek", "stream-speed",
      "zall", "zhome", "zin", "zout"], "only playback and camera controls should be visible");
    assert.equal(await p.locator("#sheet:visible, #commands:visible").count(), 0);
    assert.equal(await p.locator("#ud:visible").count(), 1, "unit details panel should be visible during live battle");
    return p.evaluate(() => LIVE.config.battleStream);
  }));
  for (const window of windows) assert.deepEqual(window, windows[0]);
  const guest = pages[1];
  if (join) {
    await guest.reload();
    await guest.locator("#stream-live").waitFor(WAIT);
    assert.equal(await guest.locator("#stream-beginning").isVisible(), true);
    assert.equal(await guest.locator("#stream-skip").isVisible(), true);
    assert.equal(await guest.locator("#map").isVisible(), false, "no spoilers before the choice");
    await guest.locator("#stream-" + join).click(WAIT);
    if (join === "beginning") {
      await guest.locator("#stream-play").click(WAIT);
      assert.ok(await guest.evaluate(() => !replay.playing && replay.time < 2 && !replay.atLive));
    } else {
      assert.ok(await guest.evaluate(() => replay.atLive && replay.time <= streamLimit(LIVE.stream)));
    }
  }
  const id = await pages[0].evaluate(() => DS.gameId);
  const firestore = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(firestore, "only shorten the clock on the emulator");
  const url = `http://${firestore}/v1/projects/${PROJECT}/databases/(default)/documents/games/${id}`;
  const patch = await fetch(url + "?updateMask.fieldPaths=battleStream.endsAt", {
    method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { battleStream: { mapValue: { fields: {
      endsAt: { timestampValue: new Date(Date.now() + 2000).toISOString() },
    } } } } }),
  });
  assert.ok(patch.ok, await patch.text());
  if (join === "beginning") {
    await guest.waitForFunction(() => LIVE.stream?.ended && !replay.playing && !sheet, null, WAIT);
    await guest.locator("#stream-jump").click(WAIT);
  }
  for (const p of pages) await p.waitForFunction(day => sheet?.type === "report" && sheet.id === day && !LIVE.stream, day, WAIT);
}

// Sign in the way a player does: ask for an emailed link, then open it. (The emulator hands the link over directly.)
async function signIn(email, startUrl = BASE + "?emulator=1", ctxOptions = {}) {
  const ctx = await browser.newContext(ctxOptions), p = await ctx.newPage();
  p.errors = []; p.on("pageerror", e => p.errors.push(String(e) + (e.stack ? "\n" + e.stack.split("\n").slice(1, 5).join("\n") : "")));
  await p.goto(startUrl);
  await p.waitForFunction(() => window.DS && DS.available === true, null, WAIT);
  await p.evaluate(e => DS.signInEmail(e), email);
  const codes = await (await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)).json();
  await p.goto(codes.oobCodes.filter(c => c.email === email).pop().oobLink);
  await p.waitForFunction(() => window.DS && DS.user && LIVE.uid && LIVE.configLoaded && LIVE.playersLoaded, null, WAIT);
  return p;
}
const register = (p, nick, real, join) => p.evaluate(async ([nick, real, join]) => {
  if (join) await joinGame();
  S.ob = 0; sheet = null; editLobby(); S.heroWar = curWarNo(); renderLobby();
  document.getElementById("mynick").value = nick; document.getElementById("myreal").value = real;
  await registerMe();
  await A.lobbyready();
}, [nick, real, join]);
const uidOf = p => p.evaluate(() => LIVE.uid);
// what a direct database read by this page's signed-in account returns: "ok", "missing" or the error code
const read = (p, path) => p.evaluate(async path => { try { const s = await firebase.firestore().doc(path).get({ source: "server" }); return s.exists ? "ok" : "missing"; } catch (e) { return e.code; } }, path);
const list = (p, path) => p.evaluate(async path => { try { const q = await firebase.firestore().collection(path).get({ source: "server" }); return "ok:" + q.size; } catch (e) { return e.code; } }, path);
const write = (p, path, data) => p.evaluate(async ([path, data]) => { try { await firebase.firestore().doc(path).set(data); return "ok"; } catch (e) { return e.code; } }, [path, data]);

before(async () => { browser = await pw.chromium.launch(); });
after(async () => { await browser.close(); });

let gameId, invite, planDay; const U = {};
const sealedBuilds = new Map();
// The host's phone is in a time zone where it is mid-morning right now, whatever the real time is. The game runs on
// the host's zone, so the test can let a lock pass "for real" by moving the battle time to earlier this morning.
const off = ((10 - new Date().getUTCHours() + 36) % 24) - 12, HOST_TZ = off === 0 ? "UTC" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;
const replays = p => p.evaluate(async () => {
  const checks = [];
  for (const day of Object.keys(LIVE.battles).sort()) {
    const b = LIVE.battles[day], { res, hash } = await prepareLiveBattle(day);
    checks.push(/^[0-9a-f]{64}$/.test(b.engineId) && hash === b.resultHash && battleHash(res) === b.resultHash);
  }
  return checks;
});

test("the first person to sign in owns the site and can open a war", async () => {
  P.host = await signIn("host@example.com", undefined, { timezoneId: HOST_TZ });
  assert.equal(await P.host.evaluate(() => LIVE.isOwner), true);
  assert.equal(await P.host.evaluate(() => LIVE.config), null);
  await P.host.evaluate(() => createGame(20, 0));
  await P.host.waitForFunction(() => inLobby() && LIVE.players[LIVE.uid], null, WAIT);
  await register(P.host, "Iron Duke", "Josh", false);
  ({ gameId, invite } = await P.host.evaluate(() => ({ gameId: DS.gameId, invite: DS.inviteUrl() })));
  assert.match(invite, /\/join\/[a-z0-9]{8,12}$/);
  U.host = await uidOf(P.host);
});

test("the invite link redirects to the game and survives signing in", async () => {
  const code = invite.split("/").pop();
  { // the link itself lands on the game with the code kept
    const p = await (await browser.newContext()).newPage(); await p.goto(invite); await p.waitForFunction(() => window.DS && DS.available === false || document.getElementById("sheet"), null, WAIT);
    assert.equal(new URL(p.url()).pathname, "/"); assert.equal(await p.evaluate(() => localStorage.getItem("ds.invite") || new URLSearchParams(location.search).get("join")), code); await p.context().close(); }
  for (const [name, nick, real] of [["alice", "Stormcaller", "Alice"], ["bob", "The Fox", "Bob"]]) {
    P[name] = await signIn(`${name}@example.com`, `${BASE}?join=${code}&emulator=1`); // opened the link first, signed in second
    await P[name].waitForFunction(() => LIVE.config && lobbyOpen(LIVE.config), null, WAIT);
    assert.equal(await P[name].evaluate(() => LIVE.isOwner), false, "guests are not hosts");
    await register(P[name], nick, real, true);
    U[name] = await uidOf(P[name]);
  }
});

test("all three see each other in the muster hall, by name, with heroes hidden", async () => {
  for (const p of Object.values(P)) {
    await p.waitForFunction(() => lobbyLords().length === 3 && LIVE.namesLoaded, null, WAIT);
    assert.deepEqual(await p.evaluate(() => lobbyLords().map(([, pl]) => lordLabel(pl)).sort()), ["Iron Duke (Josh)", "Stormcaller (Alice)", "The Fox (Bob)"]);
  }
  const seen = await P.bob.evaluate(a => LIVE.players[a], U.alice);
  assert.equal(seen.state.cls, undefined, "a rival's hero class is not sent before the first battle");
  assert.equal(seen.state.gold, undefined);
});

test("someone without the invite cannot see the game", async () => {
  P.mallory = await signIn("mallory@example.com");
  assert.equal(await P.mallory.evaluate(() => LIVE.config), null);
  assert.equal(await list(P.mallory, `games/${gameId}/players`), "permission-denied");
  assert.equal(await read(P.mallory, `games/${gameId}/players/${U.alice}/private/state`), "permission-denied");
  assert.equal(await write(P.mallory, `games/${gameId}/members/${await uidOf(P.mallory)}`, { invite: "guess-guess-guess", at: 1 }), "permission-denied");
});

test("the host starts a scheduled war early and everyone plans on the new first day", async () => {
  await P.host.evaluate(() => saveConfig({ lobbyEnds: Date.now() + 48 * 36e5 }));
  await P.host.waitForFunction(() => LIVE.config.planDay === firstBattleDate(LIVE.config), null, WAIT);
  const scheduled = await P.host.evaluate(() => LIVE.config.planDay);
  await P.host.evaluate(() => openWarPanel("schedule"));
  const previousHour = await P.host.locator("#lobbyhour").inputValue();
  const chosen = previousHour === "20" ? "21" : "20";
  await P.host.selectOption("#lobbyhour", chosen);
  assert.equal(await P.host.locator('#sheet [data-act="waropen"][data-v="start"]:enabled').count(), 0);
  await P.host.click('[data-act="lobbysave"]');
  await P.host.waitForFunction(h => LIVE.config.lockHour === +h && !sheet.saving, chosen, WAIT);
  await P.host.click('#sheet [data-act="waropen"][data-v="start"]');
  assert.equal(await P.host.evaluate(() => document.getElementById("paper").innerText.includes(hourLabel(LIVE.config.lockHour))), true);
  await P.host.click('[data-act="lobbybegin"]');
  for (const p of [P.host, P.alice, P.bob]) await p.waitForFunction(() => isLive() && LIVE.config.startDate && LIVE.config.startDate === LIVE.config.planDay && S && !S.lobbyPrep && S.week, null, WAIT);
  planDay = await P.host.evaluate(() => LIVE.config.planDay);
  assert.ok(planDay < scheduled);
  assert.equal(await P.alice.evaluate(() => liveClock().planDay), planDay, "phone and server agree on the day being planned");
  assert.equal(await P.alice.evaluate(() => rosterFor(liveClock().week).length), 3);
  // the clock belongs to the server: not even the host can move it
  assert.equal(await P.host.evaluate(async g => { try { await firebase.firestore().doc("games/" + g).update({ planDay: "2020-01-01" }); return "ok"; } catch (e) { return e.code; } }, gameId), "permission-denied");
});

test("a live departure reaches the old ally while the new private pact stays hidden", async () => {
  const act = (p, payload) => p.evaluate(data => DS.diplomacy(data), payload);
  const form = async (p, uid) => {
    const offer = await act(P.alice, { action: "propose", targetUid: uid });
    assert.equal(offer?.status, "open");
    const pact = await act(p, { action: "approve", proposalId: offer.proposalId });
    assert.equal(pact?.status, "accepted");
    await P.alice.waitForFunction(id => allyShielded(id), uid, WAIT);
    await p.waitForFunction(id => allyShielded(id), U.alice, WAIT);
  };
  await form(P.bob, U.bob);
  await P.alice.evaluate(() => { sheet = { type: "orders", grp: "alli" }; render(false); });
  await P.alice.click('#sheet [data-act="pleave"]');
  await P.alice.click('#sheet [data-act="pleaveyes"]');
  await P.alice.waitForFunction(() => !DS.busy && !currentPartners().length, null, WAIT);
  await P.bob.waitForFunction(id => !allyShielded(id) && liveDiplomacy().some(d => d.type === "left" && d.leaver === id), U.alice, WAIT);
  await form(P.host, U.host);
  assert.equal(await P.bob.evaluate(() => livePactsNow().length), 0);
  assert.equal(await P.host.evaluate(() => liveDiplomacy().some(d => d.type === "left")), false);
  assert.equal((await act(P.alice, { action: "leave", day: planDay, partners: [U.host] }))?.status, "left");
  await P.host.waitForFunction(() => !currentPartners().length, null, WAIT);
  await P.alice.waitForFunction(() => !currentPartners().length, null, WAIT);
});

test("each lord seals secret orders", async () => {
  // Both guests buy the same build. Bob leaves his seal untouched as a control.
  for (const p of [P.alice, P.bob]) {
    const build = await p.evaluate(() => {
      sheet = { type: "champ" };
      A.tlearn("3.0"); A.ibuy("sandals");
      A.buy("footman"); A.deploy(sel, freeSoldierTile()); sel = null;
      return { gold: S.gold, id: S.owned[0].id, place: S.place };
    });
    assert.ok(Object.values(build.place).includes(build.id));
    sealedBuilds.set(p, build);
  }
  await P.host.evaluate(() => {
    A.gear("weapon");
    A.trap("spike"); A.deploy(sel, placedAt("champ")); sel = null;
  });
  const seal = (p, hostile) => p.evaluate(async hostile => {
    ensureDip(); S.lists.hostile = hostile; S.tgtOk = true;
    const savingSeal = A.seal(), waiting = !S.locked && sealPending();
    await savingSeal;
    return waiting && S.locked;
  }, hostile);
  assert.ok(await seal(P.alice, [U.bob]));
  assert.ok(await seal(P.bob, [U.host]));
  assert.ok(await seal(P.host, [U.alice]));
  for (const p of [P.host, P.alice, P.bob]) await p.waitForFunction(day => Object.values(LIVE.players).filter(pl => pl.sealedFor === day).length === 3, planDay, WAIT);
  assert.equal(await read(P.alice, `games/${gameId}/players/${U.alice}/orders/${planDay}`), "ok");
  assert.equal(await P.alice.evaluate(day => LIVE.players[LIVE.uid].plans[day].targets[0], planDay), U.bob, "alice's first target is bob");
});

test("nobody can read another lord's private state or today's orders, by any route", async () => {
  for (const [spy, victim] of [["bob", "alice"], ["host", "alice"], ["alice", "bob"], ["mallory", "bob"]]) {
    const base = `games/${gameId}/players/${U[victim]}`;
    assert.equal(await read(P[spy], `${base}/private/state`), "permission-denied", `${spy} reading ${victim}'s state`);
    assert.equal(await read(P[spy], `${base}/orders/${planDay}`), "permission-denied", `${spy} reading ${victim}'s orders`);
    assert.equal(await list(P[spy], `${base}/orders`), "permission-denied", `${spy} listing ${victim}'s orders`);
    assert.equal(await list(P[spy], `${base}/private`), "permission-denied");
    assert.equal(await write(P[spy], `${base}/orders/${planDay}`, { sealed: true, targets: [] }), "permission-denied", `${spy} overwriting ${victim}'s orders`);
  }
  // and nothing secret reaches a rival's device through the game itself
  const seen = await P.bob.evaluate(a => LIVE.players[a], U.alice);
  assert.deepEqual(Object.keys(seen.plans), [], "no orders of a rival before a battle has been fought");
  assert.equal(seen.sealedFor, planDay, "only the fact that they sealed");
  assert.ok(!JSON.stringify(seen).includes(U.bob), "alice's target (bob) is nowhere in what bob's device received");
  assert.deepEqual(Object.keys(seen.state).sort(), ["banner", "cls", "items", "week"], "once registration has closed a rival's hero is public, nothing else is");
});

const aliceTaunts = () => ({
  tv: "The crown fits!", te: "Mind the moat!", tc: "A fine pile of rubble!",
  th: [{ uid: U.bob, line: "Outfoxed!" }],
});
const openAliceProfile = () => P.alice.evaluate(() => {
  document.getElementById("wskip")?.click();
  openWarPanel("identity");
});

test("post-seal castle and hero taunts change the profile without touching orders", async () => {
  const before = await P.alice.evaluate(async () => {
    const player = firebase.firestore().doc(`games/${DS.gameId}/players/${LIVE.uid}`);
    const order = await player.collection("orders").doc(S.day).get({ source: "server" });
    return { order: order.data(), seal: S.sealedSnap, stamp: S.savedAt };
  });
  const saved = aliceTaunts();
  await openAliceProfile();
  await P.alice.fill("#wp-tv", saved.tv);
  await P.alice.fill("#wp-te", saved.te);
  await P.alice.click('#sheet [data-act="wptab"][data-v="targets"]');
  await P.alice.fill("#wp-tc", saved.tc);
  await P.alice.selectOption("#wp-target", U.bob);
  await P.alice.fill("#wp-th", saved.th[0].line);
  await P.alice.click('#sheet [data-act="wpsave"]');
  await P.alice.locator("#sheet .wp-effect.saved").waitFor(WAIT);
  await P.bob.waitForFunction(uid => LIVE.players[uid].state.banner?.th?.[0]?.line === "Outfoxed!", U.alice, WAIT);
  const seen = await P.bob.evaluate(uid => LIVE.players[uid], U.alice);
  assert.deepEqual(seen.state.banner.th, saved.th);
  delete seen.state.banner.th;
  assert.ok(!JSON.stringify(seen).includes(U.bob), "only the public taunt mentions Bob before the battle");
  const after = await P.alice.evaluate(async () => {
    const player = firebase.firestore().doc(`games/${DS.gameId}/players/${LIVE.uid}`);
    const order = await player.collection("orders").doc(S.day).get({ source: "server" });
    const state = await player.collection("private").doc("state").get({ source: "server" });
    return { order: order.data(), seal: state.get("sealedSnap"), stamp: state.get("savedAt"), locked: state.get("locked"),
      lines: wProfileTaunts(state.get("banner")) };
  });
  assert.deepEqual(after, { ...before, locked: true, lines: saved });
  for (const key of Object.keys(saved)) assert.ok(!(key in after.order.banner), key + " leaked into the order");
});

test("an army save queued before the edit cannot put the old taunts back", async () => {
  const lines = await P.alice.evaluate(async () => {
    const stale = { ...S, banner: { ...S.banner, tv: "Old victory", te: "Old elimination", tc: "Old castle", th: [] } };
    await sendPlan(liveClock(), stale, S.sealedSnap);
    const player = firebase.firestore().doc(`games/${DS.gameId}/players/${LIVE.uid}`);
    const profile = await player.get({ source: "server" });
    const state = await player.collection("private").doc("state").get({ source: "server" });
    return [profile, state].map(s => wProfileTaunts(s.get("banner")));
  });
  assert.deepEqual(lines, [aliceTaunts(), aliceTaunts()]);
});

test("idle renders and listener callbacks do not advance the private save timestamp", async () => {
  const [before, after] = await P.host.evaluate(async () => {
    const ref = firebase.firestore().doc(`games/${DS.gameId}/players/${LIVE.uid}/private/state`);
    const stamp = async () => (await ref.get({ source: "server" })).get("savedAt");
    const initial = await stamp();
    liveChanged();
    await new Promise(resolve => setTimeout(resolve, 2800));
    return [initial, await stamp()];
  });
  assert.equal(after, before);
});

test("nobody can write battle results", async () => {
  for (const p of [P.host, P.alice]) assert.equal(await write(p, `games/${gameId}/battles/${planDay}`, { results: [] }), "permission-denied");
});

test("a lord's state and sealed orders are still there after closing and reopening the game", async () => {
  await P.alice.reload();
  await P.alice.waitForFunction(() => window.DS && DS.user && typeof isLive === "function" && isLive() && S && S.week, null, WAIT);
  assert.equal(await P.alice.evaluate(() => S.locked), true);
  assert.equal(await P.alice.evaluate(() => S.lists.hostile[0]), U.bob);
  assert.deepEqual(await P.alice.evaluate(() => wProfileTaunts(S.banner)), aliceTaunts());
  assert.equal(await P.alice.evaluate(() => MY_NAME), "Stormcaller (Alice)");
});

test("a lord can unseal and change orders before the lock", async () => {
  await P.alice.evaluate(async h => { S.locked = false; S.lists.hostile = [h]; queueSave(true); await MY_WRITES; }, U.host);
  await P.bob.waitForFunction(a => !LIVE.players[a].sealedFor, U.alice, WAIT);
  assert.equal(await P.alice.evaluate(day => LIVE.players[LIVE.uid].plans[day].sealed, planDay), false);
});

test("resetting a reopened draft before lock keeps the last successful seal", async () => {
  await P.alice.evaluate(() => A.seal());
  await P.host.waitForFunction(day => Object.values(LIVE.players).filter(pl => pl.sealedFor === day).length === 3, planDay, WAIT);
  await P.alice.evaluate(async () => {
    A.unseal(); A.resetplanask(); A.resetplan();
    await MY_WRITES;
  });
  await P.host.waitForFunction(a => !LIVE.players[a].sealedFor, U.alice, WAIT);
  // Reload the cleared draft, so the next day can't rely on an in-memory copy.
  await P.alice.reload();
  await P.alice.waitForFunction(day => window.DS && DS.user && typeof isLive === "function" && isLive() && LIVE.stateLoaded && S?.day === day, planDay, WAIT);
  assert.deepEqual(await P.alice.evaluate(() => [S.locked, spent(), S.items, S.owned, S.castle]), [false, 0, [], [], 1]);
});

test("when the lock passes, orders freeze and everyone is told the battle is being fought", async () => {
  // the host moves the battle time to earlier this morning (in the game's zone), so today's lock is now behind us
  await P.host.evaluate(() => saveConfig({ lockHour: tzNow(LIVE.config.tz).h }));
  for (const p of [P.host, P.alice, P.bob]) await p.waitForFunction(day => liveClock().planDay > day && battlePending() === day, planDay, WAIT);
  // Moving the hour to the start of this hour can put us inside the live window
  // or already in recovery, depending on the minute the suite happens to run.
  assert.match(await P.bob.evaluate(() => {
    render(); return document.getElementById(LIVE.stream ? "stream-status" : "hint").textContent;
  }), /Preparing the battle|battle is being fought/);
  await assert.rejects(P.alice.evaluate(() => saveWarTaunts({ tv: "Too late", te: "" })), /battle is changing over/);
  assert.equal(await write(P.alice, `games/${gameId}/players/${U.alice}/orders/${planDay}`, { sealed: true, targets: [], war: 1 }), "permission-denied", "day 1's orders can no longer be changed");
  await P.alice.addScriptTag({ url: BASE + "js/vendor/firebase/firebase-functions-compat.js" });
  assert.equal(await P.alice.evaluate(async g => { const f = firebase.app().functions("australia-southeast1"); f.useEmulator("127.0.0.1", 5001); try { await f.httpsCallable("resolveNow")({ gameId: g }); return "ok"; } catch (e) { return e.code; } }, gameId), "functions/permission-denied", "only the host can ask for a battle to be fought");
});

test("the server fights the battle; every device gets the same result and replays it identically", async () => {
  await P.host.evaluate(() => DS.resolveNow());
  await P.host.waitForFunction(day => LIVE.battles[day] && LIVE.config.planDay > day, planDay, WAIT);
  if (await P.host.evaluate(day => LIVE.config.battleStream?.day === day, planDay)) {
    const pages = [P.host, P.alice, P.bob];
    await watchStream(pages, planDay);
    for (const p of pages) await p.locator('#paper header [data-act="close"]').click(WAIT);
  }
  for (const p of [P.host, P.alice, P.bob]) await p.waitForFunction(day => LIVE.battles[day] && !battlePending() && S.day === liveClock().planDay, planDay, WAIT);
  const docs = []; for (const p of [P.host, P.alice, P.bob]) { docs.push(await p.evaluate(day => JSON.stringify(LIVE.battles[day]), planDay)); assert.deepEqual(await replays(p), [true]); }
  assert.equal(docs[0], docs[1]); assert.equal(docs[1], docs[2]);
  const b = JSON.parse(docs[0]);
  assert.equal(b.day, 1); assert.equal(b.results.length, 3); assert.match(b.resultHash, /^[0-9a-f]{16}$/);
  const { tv, te, tc, th } = b.inputs.plans.find(p => p.pid === U.alice).banner;
  assert.deepEqual({ tv, te, tc, th }, aliceTaunts());
  const hostPieces = b.inputs.plans.find(p => p.pid === U.host).pieces;
  const hero = hostPieces.find(pc => pc.kind === "champ");
  assert.ok(hostPieces.some(pc => pc.kind === "trap" && pc.type === "spike" && pc.r === hero.r && pc.c === hero.c),
    "the server keeps the trap under the hero in the sealed formation");
  assert.ok(await P.host.evaluate(() => groundTrapAt(placedAt("champ"))?.type === "spike"), "next day's draft keeps the trap in place");
  // yesterday's orders are now known to rivals (and only now): bob can see that alice marched on the host
  assert.equal(await P.bob.evaluate(([a, day]) => LIVE.players[a].plans[day].targets[0], [U.alice, planDay]), U.host);
  assert.ok(await P.bob.evaluate(a => !!RIVALS.find(r => r.id === a).seen, U.alice), "bob's map shows alice's army from yesterday");
  // day 2 planning has opened with the day's pay, and today's orders are secret again
  assert.equal(await P.alice.evaluate(() => S.locked), false);
  assert.ok(await P.alice.evaluate(() => S.gold) > 300, "income was paid");
  assert.equal(await P.alice.evaluate(() => liveClock().dayNo), 2);
  assert.equal(await read(P.bob, `games/${gameId}/players/${U.alice}/orders/${planDay}`), "permission-denied", "even fought orders are only shared through the battle record");
  assert.equal(await P.host.evaluate(() => (DS.mismatches || []).length), 0);
});

test("clearing only the overrides restores the default and keeps the previous replay intact", async () => {
  const saved = aliceTaunts(), defaults = { ...saved, tc: "", th: [] };
  await openAliceProfile();
  await P.alice.click('#sheet [data-act="wptab"][data-v="targets"]');
  await P.alice.selectOption("#wp-target", U.bob);
  assert.equal(await P.alice.inputValue("#wp-th"), saved.th[0].line);
  assert.equal(await P.alice.inputValue("#wp-tc"), saved.tc);
  await P.alice.fill("#wp-th", "");
  assert.equal(await P.alice.textContent("#sheet .wp-stage .vbubble"), saved.te);
  await P.alice.fill("#wp-tc", "");
  assert.equal(await P.alice.textContent("#sheet .wp-stage .vbubble"), saved.te);
  await P.alice.click('#sheet [data-act="wpsave"]');
  await P.alice.locator("#sheet .wp-effect.saved").waitFor(WAIT);
  await P.bob.waitForFunction(uid => LIVE.players[uid].state.banner?.th?.length === 0, U.alice, WAIT);
  assert.equal(await P.alice.evaluate(() => S.locked), false);
  assert.deepEqual(await P.alice.evaluate(() => wProfileTaunts(liveBattlePlans(S.day).plans.find(p => p.pid === LIVE.uid).banner)), defaults);
  assert.deepEqual(await P.bob.evaluate(uid => wProfileTaunts(LIVE.players[uid].state.banner), U.alice), defaults);
  await P.alice.evaluate(() => saveWarTaunts({ tv: "", te: "", tc: "", th: [] }));
  await P.bob.waitForFunction(uid => LIVE.players[uid].state.banner.tv === "", U.alice, WAIT);
  assert.deepEqual(await P.bob.evaluate(([uid, day]) => wProfileTaunts(savedBattle(day).plans.find(p => p.pid === uid).banner), [U.alice, planDay]), saved);
});

test("the next day and a fresh reset retain the army, skills and gear that fought, with one payout", async () => {
  for (const [p, build] of sealedBuilds) {
    await p.waitForFunction(day => S.paid?.[day] === 2 && S.daySnap?._tag === S.day, planDay, WAIT);
    const { fought, income, gift, start, edited, reset } = await p.evaluate(day => {
      const b = LIVE.battles[day], plan = b.inputs.plans.find(x => x.pid === LIVE.uid);
      // Santa can award this player an additional item, chosen from the ones they lack.
      const loot = b.santaKill?.pid === LIVE.uid && b.santaKill.item;
      const readBuild = () => ({
        gold: S.gold, points: spent(), base: S.tree.base, items: S.items.slice(), castle: S.castle,
        soldiers: S.owned.map(u => [u.id, u.type]), place: { ...S.place },
      });
      const start = readBuild();
      sheet = { type: "champ" };
      A.tlearn("3.0"); A.isell("sandals"); A.castleup(); A.bench(plan.pieces.find(pc => pc.kind === "unit").id);
      const edited = readBuild();
      A.resetplanask(); A.resetplan();
      return {
        fought: [plan.tree.base, plan.items, plan.castleTier], income: incomeFor(LIVE.uid, b.week, day).total,
        gift: loot ? [loot] : [],
        start, edited, reset: readBuild(),
      };
    }, planDay);
    assert.deepEqual(fought, [1, ["sandals"], 1]);
    assert.deepEqual(start, {
      gold: build.gold + income, points: 1, base: 1, items: ["sandals", ...gift],
      castle: 1, soldiers: [[build.id, "footman"]], place: build.place,
    });
    assert.equal(edited.base, 2);
    assert.equal(edited.castle, 2);
    assert.ok(!edited.items.includes("sandals") && !Object.values(edited.place).includes(build.id));
    assert.deepEqual(reset, start);
    // Test a corrupt opening snapshot independently of the successful reset.
    const kept = await p.evaluate(() => {
      const start = S.daySnap;
      try {
        S.daySnap = { ...start, tree: emptyTree() };
        A.resetplanask(); A.resetplan();
        const points = spent();
        S.daySnap = { ...start, items: [] };
        A.resetplanask();
        const panel = document.createElement("div");
        panel.innerHTML = resetPlanSheet();
        const protectedStart = panel.textContent.includes("Nothing was reset") && !panel.querySelector('[data-act="resetplan"]');
        const detected = diagReport().split("\n").some(line => line.startsWith("reset: ") && line.includes('"startItems":0'));
        A.resetplan();
        return [points, S.items, protectedStart, detected];
      } finally { S.daySnap = start; }
    });
    assert.deepEqual(kept, [1, start.items, true, true]);
  }
  // A bad start offering a full refund for yesterday's forged gear must be
  // rejected before either the upgrade or the balance changes.
  const check = await P.host.evaluate(() => {
    const start = S.daySnap, balance = S.gold;
    try {
      S.daySnap = { ...start, gold: balance + GEAR.weapon[0].cost, gear: { ...start.gear, weapon: 0 } };
      A.resetplanask(); A.resetplan();
      const guarded = S.gold === balance && S.gear.weapon === 1;
      S.daySnap = start;
      A.gear("armour");
      const bought = S.gear.armour === 1;
      A.resetplanask(); A.resetplan();
      return { guarded, bought, reset: S.gold === balance && S.gear.weapon === 1 && S.gear.armour === 0 };
    } finally { S.daySnap = start; }
  });
  assert.deepEqual(check, { guarded: true, bought: true, reset: true });
});

test("a later lock hour cannot reopen the resolved day on the phone", async () => {
  await P.host.evaluate(() => saveConfig({ lockHour: 20 }));
  await P.bob.waitForFunction(() => LIVE.config.lockHour === 20, null, WAIT);
  const result = await P.bob.evaluate(() => [S.day, LIVE.config.planDay, liveClock().planDay]);
  assert.ok(result.every(d => d === result[0] && d > planDay));
});

test("a lord with a new account gets their castle back from the host", async () => {
  const code = invite.split("/").pop();
  P.carol = await signIn("bobs-new-phone@example.com", `${BASE}?join=${code}&emulator=1`);
  await P.carol.waitForFunction(() => LIVE.config && !lobbyOpen(LIVE.config), null, WAIT);
  await P.carol.evaluate(() => joinGame()); // "Sign up for next week": not in this war
  U.carol = await uidOf(P.carol);
  assert.equal(await P.carol.evaluate(() => isLive()), false);
  const bobGold = await P.bob.evaluate(() => S.gold);
  await P.host.waitForFunction(u => LIVE.players[u], U.carol, WAIT);
  await P.host.evaluate(() => openWarPanel("support"));
  await P.host.click('[data-act="waropen"][data-v="transfer"]');
  await P.host.selectOption("#dsfrom", U.bob);
  await P.host.selectOption("#dsto", U.carol);
  await P.host.click('[data-act="dsreassign"]');
  assert.deepEqual(await P.host.evaluate(() => [sheet.from, sheet.to]), [U.bob, U.carol]);
  await P.host.click("#warconfirm");
  await P.host.waitForFunction(() => document.getElementById("toast").textContent === "The castle has a new owner.", null, WAIT);
  assert.equal(await P.host.evaluate(() => document.getElementById("toast").textContent), "The castle has a new owner.");
  await P.carol.waitForFunction(seat => LIVE.uid === seat && LIVE.config && LIVE.playersLoaded && rosterFor(liveClock().week).some(r => r.uid === seat), U.bob, WAIT); // the castle is theirs...
  await P.carol.evaluate(() => A.playgo());                                                                  // ...and tapping "Play with friends" takes them into the war
  await P.carol.waitForFunction(() => isLive() && S && S.week, null, WAIT);
  assert.equal(await P.carol.evaluate(() => S.gold), bobGold, "the army and gold came across");
  assert.equal(await P.carol.evaluate(() => MY_NAME), "The Fox (Bob)");
  assert.equal(await P.carol.evaluate(() => LIVE.uid), U.bob, "the new account plays the same seat");
  assert.deepEqual(await P.carol.evaluate(day => LIVE.battles[day].results.map(r => r.pid).sort(), planDay), [U.host, U.alice, U.bob].sort(), "the war's history is untouched");
  assert.deepEqual(await replays(P.carol), [true], "and still replays to the same result");
  await P.carol.evaluate(async () => { S.locked = true; queueSave(true); await MY_WRITES; }); // and they can seal orders for it
  await P.host.waitForFunction(u => LIVE.players[u].sealedFor === liveClock().planDay, U.bob, WAIT);
  await P.bob.waitForFunction(() => !LIVE.config, null, WAIT);
  assert.equal(await read(P.bob, `games/${gameId}/players/${U.bob}/private/state`), "permission-denied", "the old account is out");
  assert.equal(await write(P.bob, `games/${gameId}/members/${U.bob}`, { invite: code, at: 9 }), "permission-denied", "and cannot rejoin");
  await P.host.waitForFunction(() => rosterFor(liveClock().week).length === 3, null, WAIT);
});

test("the host can remove a lord, who loses access and cannot rejoin", async () => {
  await P.host.evaluate(u => DS.removeLord(u), U.bob); // the seat carol now plays
  await P.host.waitForFunction(() => rosterFor(liveClock().week).length === 2, null, WAIT);
  await P.carol.waitForFunction(() => !LIVE.config, null, WAIT);
  assert.equal(await list(P.carol, `games/${gameId}/players`), "permission-denied");
  assert.equal(await read(P.carol, `games/${gameId}/players/${U.bob}/private/state`), "permission-denied");
  assert.equal(await write(P.carol, `games/${gameId}/members/${U.carol}`, { invite: invite.split("/").pop(), at: 2 }), "permission-denied");
});

test("the host can replace the invite link; the old one stops working", async () => {
  const old = invite.split("/").pop();
  await P.host.evaluate(() => DS.newInvite());
  await P.host.waitForFunction(o => !DS.inviteUrl().endsWith(o), old, WAIT);
  assert.equal(await read(P.mallory, `invites/${old}`), "missing");
  assert.equal(await write(P.mallory, `games/${gameId}/members/${await uidOf(P.mallory)}`, { invite: old, at: 3 }), "permission-denied");
});

test("a lord can leave a war: their castle is out, they lose access, and the war is off their list", async () => {
  const lords = await P.host.evaluate(() => rosterFor(liveClock().week).length);
  await P.alice.evaluate(() => DS.leaveWar());
  await P.alice.waitForFunction(() => !LIVE.config, null, WAIT);
  await P.host.waitForFunction(n => rosterFor(liveClock().week).length === n - 1, lords, WAIT);
  assert.equal(await list(P.alice, `games/${gameId}/players`), "permission-denied");
  // the uid comes from the test, not LIVE.uid: once the lord has left, the game may have cleared it, and reading "users/undefined" is refused
  assert.equal(await P.alice.evaluate(async ([g, uid]) => { const u = await firebase.firestore().doc("users/" + uid).get({ source: "server" }); return (u.get("games") || []).includes(g) || u.get("gameId") === g; }, [gameId, U.alice]), false);
});

test("the host cannot leave their own war", async () => {
  await P.host.evaluate(() => DS.leaveWar());
  await P.host.waitForFunction(() => !DS.busy, null, WAIT);
  assert.ok(await P.host.evaluate(() => !!LIVE.config), "still in the game");
  assert.equal(await read(P.host, `games/${gameId}/members/${U.host}`), "ok");
});

test("the host can end the war early: the hall of fame is kept and registration reopens", async () => {
  await P.host.evaluate(() => DS.endWarNow());
  await P.host.waitForFunction(() => LIVE.config && LIVE.config.lobby === true && (LIVE.config.war || 1) === 2, null, WAIT);
  const hall = await P.host.evaluate(() => (LIVE.config.hall || []).map(h => h.war));
  assert.ok(hall.includes(1), "war 1 is in the hall of fame");
  assert.notEqual(await list(P.host, `games/${gameId}/battles`), "ok:0", "its battles are kept");
});

test("the host can delete the war: it is gone for everyone, with its invite link", async () => {
  const code = await P.host.evaluate(() => DS.inviteUrl().split("/").pop());
  await P.host.evaluate(() => DS.deleteWar());
  await P.host.waitForFunction(() => !LIVE.config, null, WAIT);
  assert.equal(await read(P.mallory, `invites/${code}`), "missing", "the invite link is dead");
  assert.ok(["missing", "permission-denied"].includes(await read(P.host, `games/${gameId}`)), "the game is gone");
  assert.equal(await P.host.evaluate(async ([g, uid]) => { const u = await firebase.firestore().doc("users/" + uid).get({ source: "server" }); return (u.get("games") || []).includes(g) || u.get("gameId") === g; }, [gameId, U.host]), false, "and off the host's list"); // the uid from the test, as above
});

test("auto-advance waits for the last human, streams to both players and then reopens planning", async () => {
  const host = P.quickHost = await signIn("quick-host@example.com", undefined, { timezoneId: HOST_TZ });
  await host.evaluate(() => openWarPanel("create"));
  const option = host.locator("#sheet #lobbyautostart");
  assert.equal(await option.isChecked(WAIT), false, "new wars default to scheduled battles");
  await option.check(WAIT);
  await host.locator('#sheet [data-act="lobbysave"]').click(WAIT);
  await host.waitForFunction(() => inLobby() && LIVE.players[LIVE.uid], null, WAIT);
  await register(host, "Falcon", "Finn", false);
  await host.locator('#lobby [data-act="waropen"][data-v="host"]').click(WAIT);
  await host.locator('#sheet [data-act="waropen"][data-v="schedule"]').click(WAIT);
  const lobbyOption = host.locator("#sheet #lobbyautostart");
  assert.equal(await lobbyOption.isChecked(WAIT), true);

  const code = await host.evaluate(() => DS.inviteCode());
  const guest = P.quickGuest = await signIn("quick-guest@example.com", `${BASE}?join=${code}&emulator=1`);
  await guest.waitForFunction(() => LIVE.config && lobbyOpen(LIVE.config), null, WAIT);
  assert.equal(await guest.evaluate(() => LIVE.config.autoStart), true);
  await register(guest, "Rook", "Robin", true);
  await host.evaluate(() => DS.setBots("+1"));
  await host.waitForFunction(() => lobbyLords().length === 3, null, WAIT);
  await lobbyOption.uncheck(WAIT);
  await host.locator('[data-act="lobbysave"]').click(WAIT);
  await guest.waitForFunction(() => LIVE.config.autoStart === false, null, WAIT);
  await lobbyOption.check(WAIT);
  await host.locator('#sheet [data-act="lobbysave"]').click(WAIT);
  await host.locator('#sheet [data-act="waropen"][data-v="start"]').click(WAIT);
  assert.match(await host.locator("#paper").innerText(), /Auto-advance on/i);
  await host.locator('#sheet [data-act="lobbybegin"]').click(WAIT);
  for (const p of [host, guest]) await p.waitForFunction(() => isLive() && LIVE.config.startDate === S.day && !S.lobbyPrep, null, WAIT);

  assert.equal(await guest.evaluate(() => LIVE.config.autoStart), true);
  const hostId = await uidOf(host), guestId = await uidOf(guest);
  for (const n of [1, 2]) {
    const day = await host.evaluate(() => S.day);
    for (const [p, rival] of [[host, guestId], [guest, hostId]]) {
      await p.evaluate(id => { ensureDip(); S.lists.hostile = [id]; S.tgtOk = true; open("seal"); }, rival);
    }
    await host.locator('[data-act="seal"]').click(WAIT);
    await guest.waitForFunction(([id, day]) => LIVE.players[id].sealedFor === day, [hostId, day], WAIT);
    assert.equal(await guest.evaluate(day => LIVE.battles[day], day), undefined, "the guest is still planning");
    await guest.locator('[data-act="seal"]').click(WAIT);

    // No manual resolve. Both open seal screens give way to the same live battle.
    await watchStream([host, guest], day, n === 1 ? "beginning" : "live");
    for (const p of [host, guest]) {
      assert.equal(await p.locator("#paper header h2").innerText(), `Day ${n} report`);
      assert.equal(await p.evaluate(day => LIVE.battles[day].results.length, day), 3, "the bot fought too");
      await p.locator('#paper header [data-act="close"]').click(WAIT);
      await p.waitForFunction(day => S.day === addDays(day, 1) && S.day === LIVE.config.planDay && !S.locked, day, WAIT);
    }
  }
  assert.deepEqual(await replays(guest), [true, true]);

  // A human leaving can make the remaining player ready immediately against the bot.
  const third = await host.evaluate(async () => {
    ensureDip(); S.lists.hostile = [rosterFor(liveClock().week).find(p => p.bot).uid]; S.tgtOk = true;
    await sealLiveOrders();
    return S.day;
  });
  await guest.waitForFunction(([id, day]) => LIVE.players[id].sealedFor === day, [hostId, third], WAIT);
  await guest.evaluate(() => DS.leaveWar());
  await host.waitForFunction(day => LIVE.battles[day]?.results.length === 2, third, WAIT);
});

test("the game is installable and opens with no connection", async () => {
  const p = P.alice;
  // the browser only treats the game as installable if the manifest is linked from the page's <head> and its icons load
  const man = await p.evaluate(async () => { const link = document.head.querySelector("link[rel=manifest]"); if (!link) return null; const m = await (await fetch(link.href)).json();
    const icons = await Promise.all(m.icons.map(async i => { const r = await fetch(new URL(i.src, link.href)); return r.ok && (r.headers.get("content-type") || "").startsWith("image/"); })); return { href: new URL(link.href).pathname, display: m.display, start: m.start_url, icons }; });
  assert.deepEqual(man, { href: "/manifest.webmanifest", display: "standalone", start: "/", icons: [true, true] });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller && typeof runBattle === "function", null, WAIT); // now served by the service worker
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForFunction(() => typeof runBattle === "function" && !document.getElementById("sheet").hidden, null, WAIT);
  assert.match(await p.evaluate(() => document.getElementById("paper").innerText), /Tap to continue|Play with friends/);
  assert.ok(await p.evaluate(() => { A.testgo(); return !!S && typeof S.gold === "number"; }), "practice against bots works offline");
  await p.context().setOffline(false);
});

test("no page hit a script error", () => {
  for (const [name, p] of Object.entries(P)) assert.deepEqual(p.errors, [], name);
});

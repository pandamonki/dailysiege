// Security-rule tests. Run inside the Firestore emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, getDocs, collection, query, where, writeBatch, Timestamp, serverTimestamp } from "firebase/firestore";

let env;
const G = "game1", CODE = "invite-code-1", HOST = "host", A = "alice", B = "bob", OUT = "mallory";
const db = uid => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const hour = 36e5, now = () => Date.now();
const profile = (o = {}) => ({ fromWeek: "0000-00-00", joinedAt: now(), nick: "", real: "", pending: true, ...o });

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-dailysiege", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => { await env.cleanup(); });

// A running war: host + alice + bob are in, today's lock is an hour away.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc(doc(d, "config/app"), { owner: HOST, hosts: [HOST], createdAt: 1 });
    await setDoc(doc(d, "games", G), { tz: "Australia/Sydney", lockHour: 20, lobby: true, lobbyEnds: now() - hour, createdAt: 1, host: HOST, war: 1, inviteCode: CODE, maxPlayers: 10,
      planDay: "2026-11-12", nextLockAt: Timestamp.fromMillis(now() + hour), nextPlanDay: "2026-11-13", lockAfter: Timestamp.fromMillis(now() + 25 * hour) });
    await setDoc(doc(d, "invites", CODE), { gameId: G, createdAt: 1 });
    for (const u of [HOST, A, B]) {
      await setDoc(doc(d, "games", G, "members", u), { invite: CODE, at: 1 });
      await setDoc(doc(d, "games", G, "players", u), profile({ pending: false, nick: u, real: u, joinedAt: 1000 }));
      await setDoc(doc(d, "games", G, "players", u, "private", "state"), { gold: 300, owned: [] });
      await setDoc(doc(d, "games", G, "players", u, "orders", "2026-11-11"), { sealed: true, targets: [] });
    }
    await setDoc(doc(d, "games", G, "battles", "2026-11-11"), { war: 1, week: "2026-11-11", results: [] });
  });
});
const setClock = patch => env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), "games", G), patch));
const stream = (start, end) => ({ war: 1, day: "2026-11-11", startsAt: Timestamp.fromMillis(start), endsAt: Timestamp.fromMillis(end) });

test("players can query live announcements only, with no access to scheduled, draft or hidden notices", async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    for (const status of ["draft", "scheduled", "archived", "published"]) {
      await setDoc(doc(f, "announcements", status), { status, active: status === "published" });
    }
  });
  const d = db(A), notices = collection(d, "announcements");
  await assertSucceeds(getDocs(query(notices, where("active", "==", true))));
  await assertFails(getDocs(notices));
  for (const status of ["draft", "scheduled", "archived"]) await assertFails(getDoc(doc(notices, status)));
  await assertFails(getDoc(doc(anon(), "announcements", "published")));
  await assertFails(updateDoc(doc(notices, "draft"), { active: true }));
});

// ---------- the fog of war ----------
test("a lord can read and write their own private state", async () => {
  await assertSucceeds(getDoc(doc(db(A), "games", G, "players", A, "private", "state")));
  await assertSucceeds(setDoc(doc(db(A), "games", G, "players", A, "private", "state"), { gold: 250, owned: [{ id: "u1" }] }));
});
test("nobody else can read or write a lord's private state, not even the host", async () => {
  for (const u of [B, HOST, OUT]) {
    await assertFails(getDoc(doc(db(u), "games", G, "players", A, "private", "state")));
    await assertFails(setDoc(doc(db(u), "games", G, "players", A, "private", "state"), { gold: 0 }));
    await assertFails(getDocs(collection(db(u), "games", G, "players", A, "private")));
  }
  await assertFails(getDoc(doc(anon(), "games", G, "players", A, "private", "state")));
});
test("a lord can seal today's orders before the lock and read them back", async () => {
  const ref = doc(db(A), "games", G, "players", A, "orders", "2026-11-12");
  await assertSucceeds(setDoc(ref, { sealed: true, targets: [B], betray: { [B]: "Halfway through the battle" } }));
  await assertSucceeds(getDoc(ref));
});
test("nobody else can read a lord's orders, today's or any day's, not even the host", async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "games", G, "players", A, "orders", "2026-11-12"), { sealed: true }));
  for (const u of [B, HOST, OUT]) {
    await assertFails(getDoc(doc(db(u), "games", G, "players", A, "orders", "2026-11-12")));
    await assertFails(getDoc(doc(db(u), "games", G, "players", A, "orders", "2026-11-11")));
    await assertFails(getDocs(collection(db(u), "games", G, "players", A, "orders")));
    await assertFails(setDoc(doc(db(u), "games", G, "players", A, "orders", "2026-11-12"), { sealed: true, targets: [] }));
  }
});
test("orders cannot be written once the lock has passed", async () => {
  await setClock({ nextLockAt: Timestamp.fromMillis(now() - 1000) });
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-12"), { sealed: true }));
});
test("the lock pauses edits while the battle loads, but a stalled server releases tomorrow's draft after ten minutes", async () => {
  const mine = doc(db(A), "games", G, "players", A);
  await setClock({ nextLockAt: Timestamp.fromMillis(now() - 1000) });
  await assertFails(setDoc(doc(mine, "orders", "2026-11-13"), { sealed: false }));
  await assertFails(updateDoc(mine, { sealedFor: "2026-11-13" }));
  await assertFails(updateDoc(doc(mine, "private", "state"), { gold: 20 }));
  await setClock({ nextLockAt: Timestamp.fromMillis(now() - 601000) });
  await assertSucceeds(setDoc(doc(mine, "orders", "2026-11-13"), { sealed: false }));
  await assertFails(setDoc(doc(mine, "orders", "2026-11-12"), { sealed: false }));
});
test("the stream and its lead-in allow viewing only, even with tomorrow's clock already in place", async () => {
  const alice = db(A), h = db(HOST), mine = doc(alice, "games", G, "players", A);
  for (const start of [now() + 60000, now() - 60000]) {
    await setClock({ battleStream: stream(start, now() + hour) });
    await assertSucceeds(getDoc(doc(alice, "games", G, "battles", "2026-11-11")));
    await assertSucceeds(getDoc(doc(mine, "private", "state")));
    await assertFails(updateDoc(doc(mine, "private", "state"), { gold: 0 }));
    await assertFails(updateDoc(mine, { sealedFor: "2026-11-12" }));
    await assertFails(setDoc(doc(mine, "orders", "2026-11-12"), { sealed: true }));
    await assertFails(updateDoc(doc(h, "games", G), { lockHour: 21 }));
    await assertFails(updateDoc(doc(h, "games", G, "players", A), { left: true }));
    await assertFails(deleteDoc(doc(alice, "games", G, "members", A)));
  }
  await assertSucceeds(newGame(A, "other-group", "free-invite"));
  await setClock({ battleStream: stream(now() - hour, now() - 1) });
  await assertSucceeds(setDoc(doc(mine, "orders", "2026-11-12"), { sealed: true }));
  await assertSucceeds(updateDoc(mine, { sealedFor: "2026-11-12" }));
  await assertSucceeds(updateDoc(doc(mine, "private", "state"), { gold: 20 }));
});
test("Day 7 protects registration until the stream ends, even after the old clock clears", async () => {
  const mine = doc(db(A), "games", G, "players", A);
  await setClock({ war: 2, planDay: deleteField(), nextLockAt: deleteField(), lobbyEnds: null, battleStream: stream(now() - 1, now() + hour) });
  await assertFails(updateDoc(mine, { nick: "New lord" }));
  await setClock({ battleStream: stream(now() - hour, now() - 1) });
  await assertSucceeds(updateDoc(mine, { nick: "New lord" }));
});
test("tomorrow's orders cannot be written before tonight's lock, nor any other day's", async () => {
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-13"), { sealed: true }));
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-11"), { sealed: true, targets: [B] })); // rewriting history
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-20"), { sealed: true }));
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "junk"), { sealed: true }));
});
test("orders can never be deleted", async () => {
  await assertFails(deleteDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-11")));
});
test("orders cannot be written before the server has set the clock", async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "games", G), { tz: "UTC", lockHour: 20, lobby: true, host: HOST, war: 1, inviteCode: CODE }));
  await assertFails(setDoc(doc(db(A), "games", G, "players", A, "orders", "2026-11-12"), { sealed: true }));
});

// ---------- battles ----------
test("members read battle results; nobody but the server writes them", async () => {
  await assertSucceeds(getDoc(doc(db(A), "games", G, "battles", "2026-11-11")));
  await assertSucceeds(getDocs(collection(db(A), "games", G, "battles")));
  for (const u of [A, HOST]) {
    await assertFails(setDoc(doc(db(u), "games", G, "battles", "2026-11-12"), { results: [] }));
    await assertFails(updateDoc(doc(db(u), "games", G, "battles", "2026-11-11"), { results: [{ pid: u, points: 99 }] }));
    await assertFails(deleteDoc(doc(db(u), "games", G, "battles", "2026-11-11")));
  }
  await assertFails(getDoc(doc(db(OUT), "games", G, "battles", "2026-11-11")));
});

test("a member can report a replay mismatch under their own name; only the host reads reports", async () => {
  const r = { uid: A, day: "2026-11-11", got: "aaaa", want: "bbbb", device: "test", at: 1 };
  await assertSucceeds(setDoc(doc(db(A), "games", G, "reports", "2026-11-11_" + A), r));
  await assertFails(setDoc(doc(db(B), "games", G, "reports", "2026-11-11_" + A), r));          // not as someone else
  await assertFails(setDoc(doc(db(OUT), "games", G, "reports", "2026-11-11_" + OUT), { ...r, uid: OUT })); // not from outside
  await assertFails(getDoc(doc(db(B), "games", G, "reports", "2026-11-11_" + A)));
  await assertSucceeds(getDoc(doc(db(HOST), "games", G, "reports", "2026-11-11_" + A)));
});

// ---------- public profiles ----------
test("members see every public profile; outsiders and signed-out visitors see none", async () => {
  await assertSucceeds(getDocs(collection(db(A), "games", G, "players")));
  await assertFails(getDocs(collection(db(OUT), "games", G, "players")));
  await assertFails(getDoc(doc(anon(), "games", G, "players", A)));
});
test("a lord edits only their own public profile", async () => {
  await assertSucceeds(updateDoc(doc(db(A), "games", G, "players", A), { banner: { pat: "solid", c1: "#b8322a" }, sealedFor: "2026-11-12" }));
  await assertFails(updateDoc(doc(db(B), "games", G, "players", A), { banner: { pat: "solid" } }));
});
test("only the owner can change taunts after sealing, and only before battle lock", async () => {
  const mine = doc(db(A), "games", G, "players", A);
  await assertSucceeds(updateDoc(mine, { sealedFor: "2026-11-12", banner: { pat: "cross" } }));
  await assertSucceeds(updateDoc(mine, { "banner.tv": "The crown fits!", "banner.te": "x".repeat(40) }));
  await assertFails(updateDoc(mine, { "banner.tv": "x".repeat(41) }));
  await assertFails(updateDoc(mine, { "banner.te": { gold: 100 } }));
  await assertFails(updateDoc(doc(db(HOST), "games", G, "players", A), { "banner.tv": "Spoofed" }));
  await assertSucceeds(updateDoc(mine, { "banner.te": "" }));
  await setClock({ nextLockAt: Timestamp.fromMillis(now() - hour) });
  await assertFails(updateDoc(mine, { "banner.tv": "Too late" }));
  await assertFails(updateDoc(mine, { banner: { pat: "cross" } }));
  await assertSucceeds(updateDoc(mine, { sealedFor: "2026-11-13" }));
  await setClock({ planDay: "2026-11-13", nextLockAt: Timestamp.fromMillis(now() + hour) });
  await assertSucceeds(updateDoc(mine, { "banner.tv": "Next battle" }));
});
test("castle and hero taunts validate the whole roster and freeze at battle lock", async () => {
  const d = db(A), mine = doc(d, "games", G, "players", A);
  const lines = Array.from({ length: 11 }, (_, i) => ({ uid: "rival" + i, line: "x".repeat(40) }));
  await assertSucceeds(updateDoc(mine, { sealedFor: "2026-11-12", allyReplies: { day: "2026-11-12", r: {} }, banner: { pat: "solid" } }));
  const patch = { "banner.tv": "Victory!", "banner.te": "Fallback", "banner.tc": "x".repeat(40), "banner.th": lines };
  const batch = writeBatch(d);
  batch.update(mine, patch);
  batch.update(doc(mine, "private", "state"), patch);
  await assertSucceeds(batch.commit());
  await assertFails(updateDoc(mine, { "banner.tc": "x".repeat(41) }));
  await assertFails(updateDoc(mine, { "banner.tc": 42 }));
  await assertFails(updateDoc(mine, { "banner.th": { [B]: "No!" } }));
  await assertFails(updateDoc(mine, { "banner.th": [...lines, { uid: B, line: "Extra" }] }));
  for (const bad of [null, { uid: B, line: "x".repeat(41) }, { uid: B, line: 9 }, { uid: B, line: "x", gold: 4 },
    { uid: "", line: "x" }, { uid: "x".repeat(129), line: "x" }, { uid: A, line: "Myself" }]) {
    await assertFails(updateDoc(mine, { "banner.th": [...lines.slice(0, 10), bad] }));
  }
  await assertFails(updateDoc(doc(db(B), "games", G, "players", A), { "banner.th": [] }));
  await setClock({ nextLockAt: Timestamp.fromMillis(now() - hour) });
  await assertFails(updateDoc(mine, { "banner.tc": "" }));
  await assertFails(updateDoc(mine, { "banner.th": [] }));
  await assertFails(updateDoc(mine, { "banner.th": deleteField() }));
  await assertSucceeds(updateDoc(mine, { sealedFor: "2026-11-13" }));
  await setClock({ planDay: "2026-11-13", nextLockAt: Timestamp.fromMillis(now() + hour) });
  await assertSucceeds(updateDoc(mine, { "banner.tc": "", "banner.th": [] }));
});
test("a lord shares today's answers to invitations on their profile, in the expected shape only", async () => {
  await assertSucceeds(updateDoc(doc(db(A), "games", G, "players", A), { allyReplies: { day: "2026-11-21", r: { [B]: "accept" } } }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { allyReplies: "accept everyone" }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { allyReplies: { day: "2026-11-21", r: {}, gold: 5 } }));
  await assertFails(updateDoc(doc(db(B), "games", G, "players", A), { allyReplies: { day: "2026-11-21", r: {} } }));
});
test("a public profile cannot carry anything outside the allowed fields", async () => {
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { gold: 99999 }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { kicked: false }));
});
test("names are fixed once the war has begun", async () => {
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { nick: "Someone Else" }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { real: "Bob" }));
});
test("names can be changed while registration is open, and are length-limited", async () => {
  await setClock({ lobbyEnds: null });
  await assertSucceeds(updateDoc(doc(db(A), "games", G, "players", A), { nick: "The Iron Duke", real: "Alice" }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { nick: "x".repeat(17) }));
});
test("a lord queued for a later week can still set their name", async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), "games", G, "players", A), { fromWeek: "2026-11-18" }));
  await assertSucceeds(updateDoc(doc(db(A), "games", G, "players", A), { nick: "Latecomer" }));
});
test("sign-up time cannot be back-dated to jump the seat queue", async () => {
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { joinedAt: 5 }));
  await assertSucceeds(updateDoc(doc(db(A), "games", G, "players", A), { joinedAt: now() }));
});
test("a lord cannot un-leave or mark themselves as left", async () => {
  await assertFails(updateDoc(doc(db(A), "games", G, "players", A), { left: true }));
});

// ---------- joining ----------
test("anyone signed in can look up an invite code, but cannot list codes or games", async () => {
  await assertSucceeds(getDoc(doc(db(OUT), "invites", CODE)));
  await assertFails(getDocs(collection(db(OUT), "invites")));
  await assertFails(getDocs(collection(db(OUT), "games")));
  await assertFails(getDoc(doc(anon(), "invites", CODE)));
});
test("joining needs the right invite code", async () => {
  await assertFails(setDoc(doc(db(OUT), "games", G, "members", OUT), { invite: "wrong-code", at: 1 }));
  await assertFails(setDoc(doc(db(OUT), "games", G, "players", OUT), profile())); // no membership, no profile
  await assertSucceeds(setDoc(doc(db(OUT), "games", G, "members", OUT), { invite: CODE, at: 1 }));
  await assertSucceeds(setDoc(doc(db(OUT), "games", G, "players", OUT), profile()));
  await assertSucceeds(getDocs(collection(db(OUT), "games", G, "players")));
});
test("you cannot join as somebody else", async () => {
  await assertFails(setDoc(doc(db(OUT), "games", G, "members", "carol"), { invite: CODE, at: 1 }));
});
test("the host can remove a lord, who then loses all access and cannot rejoin", async () => {
  const h = db(HOST), batch = writeBatch(h);
  batch.update(doc(h, "games", G, "players", B), { left: true, kicked: true });
  batch.delete(doc(h, "games", G, "members", B));
  batch.set(doc(h, "games", G, "banned", B), { at: 1, why: "removed" });
  await assertSucceeds(batch.commit());
  await assertFails(getDocs(collection(db(B), "games", G, "players")));
  await assertFails(getDoc(doc(db(B), "games", G, "players", B, "private", "state")));
  await assertFails(setDoc(doc(db(B), "games", G, "members", B), { invite: CODE, at: 2 }));
});
test("a lord given their old castle on a new account plays that seat, and the old account is shut out", async () => {
  const NEW = "alice-new-phone";
  await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); // what the server's reassignSeat does
    await setDoc(doc(d, "games", G, "members", NEW), { invite: CODE, at: 2, seat: A }); await deleteDoc(doc(d, "games", G, "members", A)); await setDoc(doc(d, "games", G, "banned", A), { at: 2, why: "replaced" }); });
  await assertSucceeds(getDoc(doc(db(NEW), "games", G, "players", A, "private", "state")));
  await assertSucceeds(setDoc(doc(db(NEW), "games", G, "players", A, "orders", "2026-11-12"), { sealed: true, targets: [B] }));
  await assertSucceeds(updateDoc(doc(db(NEW), "games", G, "players", A), { sealedFor: "2026-11-12" }));
  await assertFails(getDoc(doc(db(NEW), "games", G, "players", B, "private", "state")));   // still only their own seat
  await assertFails(getDoc(doc(db(A), "games", G, "players", A, "private", "state")));     // the old account is out
  await assertFails(setDoc(doc(db(A), "games", G, "members", A), { invite: CODE, at: 3 })); // and cannot rejoin
});
test("nobody can point their own membership at someone else's seat", async () => {
  await assertFails(setDoc(doc(db(OUT), "games", G, "members", OUT), { invite: CODE, at: 1, seat: A }));
  await assertFails(updateDoc(doc(db(B), "games", G, "members", B), { seat: A }));
  await assertFails(updateDoc(doc(db(HOST), "games", G, "members", B), { seat: A })); // not even the host: only the server
  await assertFails(setDoc(doc(db(A), "games", G, "banned", B), { at: 1 }));          // and only the host can bar an account
  await assertSucceeds(setDoc(doc(db(HOST), "games", G, "banned", B), { at: 1 }));
  await assertSucceeds(setDoc(doc(db(HOST), "games", G, "banned", B), { at: 2 }));     // barring twice is fine
  await assertFails(deleteDoc(doc(db(HOST), "games", G, "banned", B)));               // but it cannot be undone from a phone
  await assertFails(setDoc(doc(db(HOST), "games", G, "banned", HOST), { at: 1 }));    // and the host cannot bar themselves
});

test("the host can only touch membership fields of someone else's profile", async () => {
  await assertFails(updateDoc(doc(db(HOST), "games", G, "players", A), { nick: "Renamed" }));
  await assertFails(updateDoc(doc(db(HOST), "games", G, "players", A), { banner: {} }));
  await assertSucceeds(updateDoc(doc(db(HOST), "games", G, "players", A), { fromWeek: "0000-00-00" }));
  await assertFails(updateDoc(doc(db(A), "games", G, "players", B), { left: true })); // not the host
});

// ---------- game settings ----------
test("only the host changes game settings", async () => {
  await assertSucceeds(updateDoc(doc(db(HOST), "games", G), { lockHour: 21 }));
  await assertFails(updateDoc(doc(db(A), "games", G), { lockHour: 21 }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { lockHour: 99 }));
});
test("only the host can choose auto-advance and only while registration is open", async () => {
  const game = doc(db(HOST), "games", G);
  await assertFails(updateDoc(game, { autoStart: true }));
  await assertSucceeds(updateDoc(game, { autoStart: false })); // explicitly saving the default changes nothing
  await setClock({ lobbyEnds: now() + hour });
  await assertFails(updateDoc(doc(db(A), "games", G), { autoStart: true }));
  await assertFails(updateDoc(game, { autoStart: "on" }));
  await assertSucceeds(updateDoc(game, { autoStart: true }));
  await assertSucceeds(updateDoc(game, { lobbyEnds: now() - 1 }));
  await assertFails(updateDoc(game, { autoStart: false }));
  await assertFails(updateDoc(game, { autoStart: deleteField() }));
  await setClock({ startDate: "2026-11-12", lobbyEnds: null });
  await assertFails(updateDoc(game, { autoStart: false }));
});
test("only the host can choose war mode and map, with valid allowlists, only while registration is open", async () => {
  const game = doc(db(HOST), "games", G);
  // War already started: changing away from default fails, saving default succeeds
  await assertFails(updateDoc(game, { modeId: "ranked_climb" }));
  await assertFails(updateDoc(game, { mapId: "figure8" }));
  await assertSucceeds(updateDoc(game, { modeId: "classic", mapId: "classic" }));
  // Reopen registration
  await setClock({ lobbyEnds: now() + hour });
  // Non-host rejected
  await assertFails(updateDoc(doc(db(A), "games", G), { modeId: "ranked_climb", mapId: "ladder" }));
  // Invalid values / wrong types rejected (negative cases)
  await assertFails(updateDoc(game, { modeId: "invalid_mode" }));
  await assertFails(updateDoc(game, { mapId: "invalid_map" }));
  await assertFails(updateDoc(game, { modeId: 123 }));
  await assertFails(updateDoc(game, { mapId: null }));
  // Valid host selections succeed while registration is open
  await assertSucceeds(updateDoc(game, { modeId: "ranked_climb", mapId: "figure8" }));
  // Once registration closes, modeId and mapId lock
  await assertSucceeds(updateDoc(game, { lobbyEnds: now() - 1 }));
  await assertFails(updateDoc(game, { modeId: "classic" }));
  await assertFails(updateDoc(game, { mapId: "classic" }));
  await setClock({ startDate: "2026-11-12", lobbyEnds: null });
  await assertFails(updateDoc(game, { modeId: "twosides" }));
  await assertFails(updateDoc(game, { mapId: "twosides" }));
});
test("nobody, not even the host, can move the lock or the day being planned", async () => {
  await assertFails(updateDoc(doc(db(HOST), "games", G), { battleStream: stream(now(), now() + hour) }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { nextLockAt: Timestamp.fromMillis(now() + 99 * hour) }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { planDay: "2026-11-11" }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { nextPlanDay: "2026-11-12" }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { startDate: "2026-11-01" }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { roster: { war: 1, week: "2026-11-12", uids: [HOST] } })); // the war's locked lords are the server's alone
  await assertFails(updateDoc(doc(db(HOST), "games", G), { skipDays: [] }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { lobbyRemindedAt: now() }));
});
test("the host cannot hand the game to someone else or skip war numbers", async () => {
  await assertFails(updateDoc(doc(db(HOST), "games", G), { host: A }));
  await assertFails(updateDoc(doc(db(HOST), "games", G), { war: 5 }));
  await assertSucceeds(updateDoc(doc(db(HOST), "games", G), { war: 2, lobbyEnds: null }));
});
test("games cannot be deleted", async () => {
  await assertFails(deleteDoc(doc(db(HOST), "games", G)));
});

// ---------- creating a game ----------
const newGame = (h, id, code, extra = {}) => {
  const d = db(h), b = writeBatch(d);
  b.set(doc(d, "games", id), { tz: "UTC", lockHour: 20, lobby: true, createdAt: now(), host: h, war: 1, inviteCode: code, maxPlayers: 10, ...extra });
  b.set(doc(d, "invites", code), { gameId: id, createdAt: now() });
  b.set(doc(d, "games", id, "members", h), { invite: code, at: now() });
  b.set(doc(d, "games", id, "players", h), profile());
  return b.commit();
};
test("a site host creates a game, its invite, and joins it in one go", async () => {
  await assertSucceeds(newGame(HOST, "game2", "second-invite"));
});
test("any signed-in player can create a game, while signed-out users cannot", async () => {
  await assertSucceeds(newGame(A, "game3", "third-invite"));
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "games", "game3b"), { host: A, war: 1, inviteCode: "anon-invite", maxPlayers: 8, tz: "UTC", lockHour: 20, lobby: true, createdAt: 1 }));
});
test("a new game cannot be created with the clock already set, or for another host", async () => {
  await assertFails(newGame(HOST, "fake-stream", "fake-invite", { battleStream: stream(now(), now() + hour) }));
  await assertFails(newGame(HOST, "game4", "fourth-invite", { planDay: "2026-01-01" }));
  await assertFails(newGame(HOST, "game5", "fifth-invite", { host: A }));
  await assertFails(newGame(HOST, "game6", "sixth-invite", { lobbyRemindedAt: now() }));
});
test("an invite code cannot be pointed at a game you do not host", async () => {
  await assertFails(setDoc(doc(db(A), "invites", "hijacked-code"), { gameId: G, createdAt: 1 }));
  await assertFails(setDoc(doc(db(A), "invites", CODE), { gameId: "elsewhere", createdAt: 1 }));
});

// ---------- site ownership ----------
test("the first person to sign in claims the site; nobody can claim it again", async () => {
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), "config/app")));
  await assertFails(setDoc(doc(db(A), "config/app"), { owner: B, hosts: [B], createdAt: 1 })); // not for someone else
  await assertSucceeds(setDoc(doc(db(A), "config/app"), { owner: A, hosts: [A], createdAt: 1 }));
  await assertFails(setDoc(doc(db(B), "config/app"), { owner: B, hosts: [B], createdAt: 1 }));
  await assertFails(updateDoc(doc(db(B), "config/app"), { hosts: [A, B] }));
  await assertSucceeds(updateDoc(doc(db(A), "config/app"), { hosts: [A, B] }));
});

// ---------- personal settings ----------
test("users/{uid} is private to that person", async () => {
  await assertSucceeds(setDoc(doc(db(A), "users", A), { gameId: G }));
  await assertFails(getDoc(doc(db(B), "users", A)));
  await assertFails(setDoc(doc(db(B), "users", A), { gameId: "x" }));
});

test("signed-out visitors can read nothing at all", async () => {
  for (const p of [["config", "app"], ["games", G], ["games", G, "battles", "2026-11-11"], ["users", A], ["feedback", "f1"]]) await assertFails(getDoc(doc(anon(), ...p)));
});

// ---------- ideas & fixes boards ----------
const dbWithEmail = (uid, email, email_verified = true) => env.authenticatedContext(uid, { email, email_verified }).firestore();
const fbDoc = (uid, extra = {}) => ({
  kind: "idea", title: "Castle skins", body: "Cosmetic towers", status: "open", adminNote: "",
  authorUid: uid, authorName: "Alice", createdAt: 1000, votes: { [uid]: true }, ...extra,
});

test("any signed-in player can submit ideas/feedback/bugs, read them, and toggle only their own vote", async () => {
  await assertSucceeds(setDoc(doc(db(A), "feedback", "f1"), fbDoc(A)));
  await assertSucceeds(setDoc(doc(db(B), "feedback", "f2"), fbDoc(B, { kind: "bug", title: "Wall bug", authorName: "Bob" })));
  await assertSucceeds(setDoc(doc(db(A), "feedback", "f3"), fbDoc(A, { kind: "feedback", title: "Love the map", authorName: "Alice" })));
  await assertFails(setDoc(doc(db(A), "feedback", "badkind"), fbDoc(A, { kind: "other" })));
  await assertSucceeds(getDocs(collection(db(OUT), "feedback")));
  // B votes and unvotes on A's idea
  await assertSucceeds(updateDoc(doc(db(B), "feedback", "f1"), { [`votes.${B}`]: true }));
  await assertSucceeds(updateDoc(doc(db(B), "feedback", "f1"), { [`votes.${B}`]: deleteField() }));
  // B cannot forge A's vote or remove A's vote
  await assertFails(updateDoc(doc(db(B), "feedback", "f1"), { [`votes.${A}`]: deleteField() }));
  await assertFails(updateDoc(doc(db(B), "feedback", "f1"), { [`votes.${OUT}`]: true }));
  // Cannot create with fake author, non-open status, adminNote, or extra votes
  await assertFails(setDoc(doc(db(B), "feedback", "bad1"), fbDoc(A)));
  await assertFails(setDoc(doc(db(B), "feedback", "bad2"), fbDoc(B, { status: "done" })));
  await assertFails(setDoc(doc(db(B), "feedback", "bad3"), fbDoc(B, { adminNote: "fake" })));
  await assertFails(setDoc(doc(db(B), "feedback", "bad4"), fbDoc(B, { votes: { [B]: true, [A]: true } })));
});

test("only verified admin emails can manage or delete feedback items", async () => {
  await assertSucceeds(setDoc(doc(db(A), "feedback", "f1"), fbDoc(A)));
  const admin1 = dbWithEmail("adm1", "pandamonkidluffy@gmail.com", true);
  const admin2 = dbWithEmail("adm2", "Joshuadeacon1993@gmail.com", true);
  const unverified = dbWithEmail("adm3", "joshuadeacon1993@gmail.com", false);
  // Regular users (including the author and host) and unverified admin email cannot manage or delete
  for (const d of [db(A), db(B), db(HOST), unverified]) {
    await assertFails(updateDoc(doc(d, "feedback", "f1"), { status: "planned" }));
    await assertFails(updateDoc(doc(d, "feedback", "f1"), { adminNote: "Soon" }));
    await assertFails(deleteDoc(doc(d, "feedback", "f1")));
  }
  const admin3 = dbWithEmail("adm4", "zmcolbert@protonmail.com", true);
  await assertSucceeds(updateDoc(doc(admin3, "feedback", "f1"), { status: "planned" }));
  await assertSucceeds(updateDoc(doc(admin1, "feedback", "f1"), { status: "planned", adminNote: "On the roadmap" }));
  await assertSucceeds(updateDoc(doc(admin2, "feedback", "f1"), { status: "done" }));
  // Even admins cannot mutate authorUid/kind/createdAt
  await assertFails(updateDoc(doc(admin1, "feedback", "f1"), { authorUid: "adm1" }));
  await assertSucceeds(deleteDoc(doc(admin2, "feedback", "f1")));
});

test("allianceBoard is server-written only and readable only by listed alliance members", async () => {
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), "games", G, "allianceBoard", "note1"), {
      type: "note", war: 1, day: "2026-11-11", uid: A, text: "Hit C together",
      visibleTo: [A, HOST], createdAt: now(),
    })
  );
  // Listed alliance members can read directly and via array-contains query
  await assertSucceeds(getDoc(doc(db(A), "games", G, "allianceBoard", "note1")));
  await assertSucceeds(getDoc(doc(db(HOST), "games", G, "allianceBoard", "note1")));
  await assertSucceeds(getDocs(query(collection(db(A), "games", G, "allianceBoard"), where("visibleTo", "array-contains", A))));
  await assertFails(getDocs(collection(db(A), "games", G, "allianceBoard")));
  // Non-allied player in same game and outsider cannot read
  await assertFails(getDoc(doc(db(B), "games", G, "allianceBoard", "note1")));
  await assertFails(getDoc(doc(db(OUT), "games", G, "allianceBoard", "note1")));
  await assertFails(getDoc(doc(anon(), "games", G, "allianceBoard", "note1")));
  // Direct client writes are always denied
  await assertFails(setDoc(doc(db(A), "games", G, "allianceBoard", "forged"), { type: "note", visibleTo: [A], text: "hi" }));
  await assertFails(updateDoc(doc(db(A), "games", G, "allianceBoard", "note1"), { text: "edited" }));
  await assertFails(deleteDoc(doc(db(A), "games", G, "allianceBoard", "note1")));
});

test("only the inviter and their chosen ally can read a private backing invitation", async () => {
  const path = "games/" + G + "/diplomacy/secret";
  const invite = { type: "backing", inviter: A, partner: B, target: HOST, visibleTo: [A, B], public: false, status: "open" };
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), invite));
  for (const u of [A, B]) {
    await assertSucceeds(getDoc(doc(db(u), path)));
    await assertFails(updateDoc(doc(db(u), path), { status: "accepted" }));
  }
  for (const u of [HOST, OUT]) await assertFails(getDoc(doc(db(u), path)));
  await assertFails(setDoc(doc(db(A), path + "2"), { ...invite, status: "accepted" }));
});

test("streamViewers allows members to publish and read own live viewer presence during an active battle stream", async () => {
  await setClock({ battleStream: { day: "2026-11-11", war: 1, startsAt: Timestamp.fromMillis(now() - 5000), endsAt: Timestamp.fromMillis(now() + 60000) } });
  const aRef = doc(db(A), "games", G, "streamViewers", A);
  const bRef = doc(db(A), "games", G, "streamViewers", B);
  await assertSucceeds(setDoc(aRef, { war: 1, day: "2026-11-11", at: serverTimestamp() }));
  await assertSucceeds(getDocs(collection(db(B), "games", G, "streamViewers")));
  // Cannot forge another user's presence, invalid timestamps, or extra fields
  await assertFails(setDoc(bRef, { war: 1, day: "2026-11-11", at: serverTimestamp() }));
  await assertFails(setDoc(aRef, { war: 1, day: "2026-11-11", at: Timestamp.fromMillis(now() + hour) }));
  await assertFails(setDoc(aRef, { war: 1, day: "2026-11-11", at: serverTimestamp(), extra: true }));
  // Non-members cannot read or write
  await assertFails(getDocs(collection(db(OUT), "games", G, "streamViewers")));
  await assertFails(setDoc(doc(db(OUT), "games", G, "streamViewers", OUT), { war: 1, day: "2026-11-11", at: serverTimestamp() }));
  // Own presence can be deleted, not another's
  await assertFails(deleteDoc(doc(db(B), "games", G, "streamViewers", A)));
  await assertSucceeds(deleteDoc(aRef));
});

test("group name and frontName enforce length bounds and groupKey is server-only", async () => {
  const game = doc(db(HOST), "games", G);
  // Host can set valid group name and frontName
  await assertSucceeds(updateDoc(game, { name: "The Boys War", frontName: "Two Sides" }));
  // Negative: non-host cannot rename
  await assertFails(updateDoc(doc(db(A), "games", G), { name: "Hijacked" }));
  // Negative: exceeding max lengths or non-string types fail
  await assertFails(updateDoc(game, { name: "x".repeat(33) }));
  await assertFails(updateDoc(game, { frontName: "y".repeat(29) }));
  await assertFails(updateDoc(game, { name: 12345 }));
  // Negative: clients (even host) cannot set or change server-only groupKey
  await assertFails(updateDoc(game, { groupKey: "forged-group" }));
});

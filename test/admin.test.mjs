import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import {
  isAdminAuth, listAllWars, getWarDetail, checkWarAction, saveAnnouncement, sendAnnouncementPush, publishDueAnnouncements,
} from "../functions/lib/admin.js";

// A serial transaction stub and counted reads. No Firebase credentials, emulator or network.
function database(records) {
  let queue = Promise.resolve();
  const reads = {};
  const read = path => {
    const name = path.split("/").at(-2);
    reads[name] = (reads[name] || 0) + 1;
    const data = records[path];
    return { ref: doc(path), exists: !!data, id: path.split("/").at(-1), data: () => data, get: k => data?.[k] };
  };
  const doc = path => ({
    path, id: path.split("/").at(-1), get: async () => read(path),
    update: patch => { records[path] = { ...records[path], ...patch }; },
    collection: name => collection(path + "/" + name),
  });
  function collection(path) {
    let filter = () => true;
    return {
      select() { return this; },
      where(field, cmp, value) { assert.equal(cmp, "=="); filter = row => row[field] === value; return this; },
      doc: id => doc(path + "/" + id),
      get: async () => ({
        docs: Object.keys(records).filter(p => p.startsWith(path + "/") && !p.slice(path.length + 1).includes("/") && filter(records[p])).map(read),
      }),
    };
  }
  return {
    reads, collection, getAll: async (...refs) => refs.filter(ref => ref.path).map(ref => read(ref.path)),
    runTransaction(fn) {
      const op = queue.then(() => fn({
        get: ref => ref.get(), set: (ref, data) => ref.update(data), update: (ref, data) => ref.update(data),
        delete: ref => { delete records[ref.path]; },
      }));
      queue = op.catch(() => {});
      return op;
    },
  };
}

test("admin summary pages never read battles or account contacts and load only the page's seat flags", async () => {
  const rows = {};
  for (let i = 0; i < 13; i++) {
    const id = "games/group" + i;
    rows[id] = { host: "human", lobby: true, createdAt: 100 + i, inviteCode: "testcode" + i };
    rows[id + "/players/human"] = { nick: "Lady " + i };
    rows[id + "/players/bot"] = { bot: true };
    for (let j = 0; j < i * 10; j++) rows[id + "/battles/" + j] = {};
  }
  const db = database(rows), result = await listAllWars(db);
  assert.equal(result.total, 13);
  assert.equal(result.pages, 2);
  assert.equal(result.wars[0].hostName, "Lady 12");
  assert.ok(result.wars.every(w => w.humans === 1 && w.bots === 1 && !("hostEmail" in w)));
  assert.deepEqual(db.reads, { games: 13, players: 20 });
  assert.equal((await listAllWars(db, { query: "Lady 8" })).total, 1);
  assert.equal((await listAllWars(db, { query: "TEST-CODE9" })).total, 1);
  assert.equal((await listAllWars(db, { stage: "live" })).total, 0);
  assert.equal((await listAllWars(db, { page: 1 })).wars.length, 3);
});

test("admin detail counts only current war results and uses official wins before UID", async () => {
  const g = { host: "playerA", war: 2, lobby: true };
  const rows = { "games/group1": g, "games/group1/players/playerA": { nick: "Alice" }, "games/group1/players/playerB": { nick: "Bea" },
    "games/group1/battles/old": { war: 1, results: [{ pid: "playerA", points: 999 }] } };
  const db = database(rows);
  const lobby = await getWarDetail(db, null, "group1");
  assert.equal(lobby.war.battlesCount, 0);
  assert.ok(lobby.players.every(p => !p.points && !p.rank));
  assert.equal(db.reads.members, undefined);
  g.planDay = g.startDate = "2027-01-05";
  rows["games/group1/battles/new"] = { war: 2, day: 1, results: [{ pid: "playerA", points: 8, place: 2, kills: 9 }, { pid: "playerB", points: 8, place: 1 }] };
  const live = await getWarDetail(db, null, "group1");
  assert.deepEqual(live.players.map(p => [p.uid, p.rank, p.points]), [["playerB", 1, 8], ["playerA", 2, 8]]);
  const confirmation = { gameId: "group1", hostUid: "playerA", war: 2, planDay: g.planDay, confirm: "END" };
  assert.equal(await checkWarAction(db, confirmation, "END"), "group1");
  await assert.rejects(checkWarAction(db, confirmation, "DELETE"));
  g.war++;
  await assert.rejects(checkWarAction(db, confirmation, "END"), /changed/);
  for (const verified of [true, false]) {
    assert.equal(isAdminAuth({ token: { email: "zmcolbert@protonmail.com", email_verified: verified } }), verified);
  }
  assert.equal(isAdminAuth({ token: { email: "test@example.com", email_verified: true } }), false);
});

const draft = { id: "notice1", title: "New rules", body: "- Read on", pushBody: "Custom snippet", showPopup: true,
  mode: "draft", timing: "now", sendPush: true, version: 0 };
const devices = () => ({ "users/a": { fcmTokens: ["one", "two"] }, "users/b": { fcmTokens: ["one"] } });
test("notice delivery rejects contradictions, bad times, drafts, hidden items, cancelled schedules and stale reviews", async () => {
  const rows = devices(), db = database(rows), calls = [], send = token => calls.push(token);
  const future = Date.now() + 60000;
  const scheduled = { ...draft, mode: "schedule", timing: "schedule", publishAt: future };
  for (const change of [{ mode: "publish" }, { timing: "now" }, { publishAt: null }, { publishAt: Date.now() - 1 }, { expiresAt: future - 1 }]) {
    await assert.rejects(saveAnnouncement(db, send, { ...scheduled, ...change }));
  }
  await saveAnnouncement(db, send, draft);
  await assert.rejects(sendAnnouncementPush(db, send, { ...draft, version: 1 }), /live/);
  await saveAnnouncement(db, send, { ...scheduled, version: 1 });
  await assert.rejects(sendAnnouncementPush(db, send, { ...draft, version: 2 }), /live/);
  await saveAnnouncement(db, send, { ...draft, mode: "cancel", version: 2 });
  assert.equal(rows["announcements/notice1"].pendingPush, false);
  assert.equal(rows["announcements/notice1"].pushBody, "Custom snippet");
  await assert.rejects(saveAnnouncement(db, send, { ...scheduled, version: 2 }), /changed/);
  await saveAnnouncement(db, send, { ...draft, mode: "publish", version: 3, sendPush: false });
  await saveAnnouncement(db, send, { ...draft, mode: "hide", version: 4 });
  await assert.rejects(sendAnnouncementPush(db, send, { ...draft, version: 5 }), /live/);
  assert.deepEqual(calls, []);
});

test("manual, immediate and scheduled push retries deliver at most once and report partial delivery", async () => {
  for (const mode of ["manual", "immediate", "scheduled"]) {
    const rows = devices(), db = database(rows), calls = [];
    const send = async (token, msg) => { calls.push([token, msg.body]); if (token === "two") throw new Error("offline"); };
    const schedule = mode === "scheduled";
    const notice = { ...draft, mode: schedule ? "schedule" : "publish", timing: schedule ? "schedule" : "now",
      publishAt: schedule ? Date.now() + 60000 : null, sendPush: mode !== "manual" };
    await saveAnnouncement(db, send, notice);
    if (schedule) {
      rows["announcements/notice1"].publishAt = Date.now() - 1;
      await Promise.all([publishDueAnnouncements(db, send), publishDueAnnouncements(db, send)]);
    }
    if (mode === "manual") await sendAnnouncementPush(db, send, { ...draft, version: 1 });
    const item = rows["announcements/notice1"];
    assert.equal(item.delivery.status, "partial");
    assert.equal(item.delivery.sent, 1);
    assert.equal(item.delivery.failed, 1);
    assert.equal(item.pendingPush, false);
    await assert.rejects(sendAnnouncementPush(db, send, { ...draft, version: item.version }));
    await assert.rejects(saveAnnouncement(db, send, notice));
    assert.deepEqual(calls, [["one", "Custom snippet"], ["two", "Custom snippet"]]);
  }
});

test("live announcements can be edited in place without re-pushing or losing publication time", async () => {
  const rows = devices(), db = database(rows), calls = [];
  const send = async (token, msg) => { calls.push([token, msg.title, msg.body]); };
  await saveAnnouncement(db, send, { ...draft, mode: "publish", timing: "now", sendPush: true, inPatchNotes: true });
  const first = rows["announcements/notice1"];
  const originalPublishedAt = first.publishedAt;
  assert.equal(first.status, "published");
  assert.equal(first.version, 1);
  assert.equal(first.rev, 1);
  assert.equal(calls.length, 2);

  // Reject converting live notice to draft/schedule or re-sending push or using stale version
  await assert.rejects(saveAnnouncement(db, send, { ...draft, mode: "draft", version: 1, sendPush: false }), /stay live/);
  await assert.rejects(saveAnnouncement(db, send, { ...draft, mode: "schedule", timing: "schedule", publishAt: Date.now() + 60000, version: 1, sendPush: false }), /stay live/);
  await assert.rejects(saveAnnouncement(db, send, { ...draft, mode: "publish", version: 1, sendPush: true }), /already requested/);
  await assert.rejects(saveAnnouncement(db, send, { ...draft, mode: "publish", version: 0, sendPush: false }), /changed/);

  // Edit live notice in place (without reannounce -> rev stays 1, no duplicate push)
  const res1 = await saveAnnouncement(db, send, {
    ...draft, mode: "publish", timing: "now", sendPush: false, inPatchNotes: true,
    title: "Updated rules", body: "Fixed typo", version: 1, reannounce: false,
  });
  assert.equal(res1.status, "published");
  assert.equal(res1.push, null);
  const after1 = rows["announcements/notice1"];
  assert.equal(after1.title, "Updated rules");
  assert.equal(after1.body, "Fixed typo");
  assert.equal(after1.publishedAt, originalPublishedAt);
  assert.equal(after1.version, 2);
  assert.equal(after1.rev, 1);
  assert.equal(after1.delivery.status, "sent");
  assert.equal(calls.length, 2);

  // Edit live notice with reannounce: true -> rev increments so popup shows again
  await saveAnnouncement(db, send, {
    ...draft, mode: "publish", timing: "now", sendPush: false, inPatchNotes: true,
    title: "Updated rules v2", body: "Important change", version: 2, reannounce: true,
  });
  const after2 = rows["announcements/notice1"];
  assert.equal(after2.rev, 2);
  assert.equal(after2.version, 3);
  assert.equal(after2.publishedAt, originalPublishedAt);

  // Editing an already-expired live notice succeeds if expiry is unchanged, rejects new past expiry
  const pastExpiry = Date.now() - 60000;
  rows["announcements/notice1"].expiresAt = pastExpiry;
  await saveAnnouncement(db, send, {
    ...draft, mode: "publish", timing: "now", sendPush: false, inPatchNotes: true,
    title: "Still editable", body: "Patch note typo fix", expiresAt: pastExpiry, version: 3,
  });
  assert.equal(rows["announcements/notice1"].title, "Still editable");
  await assert.rejects(saveAnnouncement(db, send, {
    ...draft, mode: "publish", timing: "now", sendPush: false, inPatchNotes: true,
    title: "Bad expiry", body: "Body", expiresAt: pastExpiry - 60000, version: 4,
  }), /future/);

  // Live notice that was NEVER pushed can send a one-time push during a live edit
  const rows2 = devices(), db2 = database(rows2), calls2 = [];
  const send2 = async (token, msg) => { calls2.push([token, msg.title, msg.body]); };
  await saveAnnouncement(db2, send2, { ...draft, id: "notice2", mode: "publish", timing: "now", sendPush: false, inPatchNotes: true });
  assert.equal(calls2.length, 0);
  const resPush = await saveAnnouncement(db2, send2, {
    ...draft, id: "notice2", mode: "publish", timing: "now", sendPush: true, inPatchNotes: true,
    title: "Now with push", body: "Updated body", pushBody: "Live edit push", version: 1,
  });
  assert.equal(resPush.push.status, "sent");
  assert.deepEqual(calls2, [["one", "Now with push", "Live edit push"], ["two", "Now with push", "Live edit push"]]);
  await assert.rejects(saveAnnouncement(db2, send2, {
    ...draft, id: "notice2", mode: "publish", timing: "now", sendPush: true, inPatchNotes: true, version: 2,
  }), /already requested/);

  // Archived notices still cannot be edited directly
  await saveAnnouncement(db2, send2, { id: "notice2", mode: "hide", version: 2 });
  await assert.rejects(saveAnnouncement(db2, send2, { ...draft, id: "notice2", mode: "publish", version: 3, sendPush: false }), /draft, scheduled, or live/);
});

function portal() {
  const waiting = {}, requests = [];
  const groups = ["gameAAA", "gameBBB"].map(id => ({ id, hostName: id, hostUid: "host" + id, war: 3, day: 2, status: "Day 2", planDay: "2027-01-06" }));
  const ds = {
    user: { uid: "staff" }, isAdmin: () => true,
    adminCall(op, data) {
      if (op === "wars") return { wars: groups, total: groups.length };
      if (op === "detail") return new Promise((resolve, reject) => {
        const war = groups.find(g => g.id === data.gameId);
        waiting[war.id] = { finish: () => resolve({ war, players: [], battles: [] }), fail: () => reject(new Error("late failure")) };
      });
      if (op === "notifs") return { filter: "draft", counts: {}, announcements: [] };
      requests.push({ op, data });
      return new Promise(() => {});
    },
  };
  const ctx = vm.createContext({
    DS: ds, sheet: { type: "admin" }, document: { querySelector() {}, addEventListener() {} }, requestAnimationFrame() {},
    crypto: { randomUUID }, head: (_icon, title, sub) => title + " " + sub, menuLink: () => "", esc: String, formatAnnBody: String,
    toast() {}, render() {},
  });
  ctx.window = ctx;
  for (const path of ["sheets/admin.js", "actions.js"]) vm.runInContext(fs.readFileSync(new URL("../js/ui/" + path, import.meta.url), "utf8"), ctx);
  const actions = vm.runInContext("A", ctx);
  ctx.adminSheet();
  const tick = () => new Promise(done => setImmediate(done));
  return { ctx, waiting, actions, requests, tick };
}
test("admin ignores stale successes and failures, closed pages, and mismatched confirmations", async () => {
  for (const order of ["first", "last", "failure", "closed"]) {
    const { ctx, waiting, actions, requests, tick } = portal();
    actions.admtab("wars"); await tick();
    actions.admwar("gameAAA"); actions.admback(); actions.admwar("gameBBB");
    if (order === "first") { waiting.gameAAA.finish(); await tick(); assert.match(ctx.adminSheet(), /Loading/); }
    if (order === "closed") ctx.sheet = null;
    waiting.gameBBB.finish(); await tick();
    if (order === "failure") waiting.gameAAA.fail();
    else if (order !== "first") waiting.gameAAA.finish();
    await tick();
    if (order === "closed") { assert.equal(ctx.sheet, null); continue; }
    actions.admpanel("actions");
    const html = ctx.adminSheet();
    assert.doesNotMatch(html, /gameAAA|late failure/);
    assert.match(html, /data-act="admdel" data-v="gameBBB"/);
    assert.match(html, /data-act="admend" data-v="gameBBB"/);
    actions.admdel("gameAAA");
    assert.equal(ctx.sheet.tab, "detail");
    actions.admdel("gameBBB");
    assert.match(ctx.adminSheet(), /Delete entire group/);
    actions.admconfirmwar("gameAAA");
    assert.equal(requests.length, 0);
    actions.admconfirmwar("gameBBB");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].op, "deleteGroup");
    assert.equal(requests[0].data.gameId, "gameBBB");
  }
});
test("admin editor review preserves the chosen time and only submits the reviewed schedule", async () => {
  const { ctx, actions, requests, tick } = portal();
  actions.admtab("notifs"); await tick();
  actions.admnew();
  Object.assign(ctx.sheet.draft, { title: "Title", body: "Body" });
  actions.admstep();
  const when = ctx.toLocalInput(Date.now() + 3600000);
  Object.assign(ctx.sheet.draft, { timing: "schedule", publishAt: when, sendPush: true, pushBody: "Short message" });
  actions.admstep();
  assert.match(ctx.adminSheet(), /Short message/);
  assert.match(ctx.adminSheet(), />Schedule<\/button>/);
  actions.admback();
  assert.equal(ctx.sheet.draft.publishAt, when);
  actions.admstep();
  ctx.sheet.draft.pushBody = "Unreviewed";
  actions.admsaveann();
  assert.equal(requests.length, 0);
  actions.admback(); actions.admstep(); actions.admsaveann();
  assert.equal(requests[0].data.mode, "schedule");
  assert.equal(requests[0].data.publishAt, new Date(when).getTime());
  assert.equal(requests[0].data.pushBody, "Unreviewed");
});

test("admin UI allows editing live announcements in place without draft or duplicate push controls", async () => {
  const { ctx, actions, requests, tick } = portal();
  const liveNotice = {
    id: "live1", status: "published", active: true, version: 2, rev: 1,
    title: "Live Notice", sub: "Sub", body: "Original body", category: "announcement",
    showPopup: true, inPatchNotes: true, pinned: false, wantPush: true,
    publishedAt: Date.now() - 3600000, updatedAt: Date.now() - 3600000,
    delivery: { status: "sent", sent: 3, failed: 0, total: 3 },
  };
  ctx.DS.adminCall = (op, data) => {
    if (op === "notifs") return { filter: "published", counts: { published: 1 }, announcements: [liveNotice], fetchedAt: Date.now() };
    requests.push({ op, data });
    return new Promise(() => {});
  };
  actions.admtab("notifs"); await tick();
  const queueHtml = ctx.adminSheet();
  assert.match(queueHtml, /data-act="admeditann" data-v="live1"/);

  actions.admeditann("live1");
  assert.equal(ctx.sheet.tab, "editor");
  assert.equal(ctx.sheet.draft.sendPush, false);
  const step1Html = ctx.adminSheet();
  assert.match(step1Html, /Live announcement · Step 1 of 3/);
  assert.doesNotMatch(step1Html, /admsavedraft/);

  ctx.sheet.draft.title = "Edited Live Notice";
  ctx.sheet.draft.body = "Updated body";
  actions.admstep();
  const step2Html = ctx.adminSheet();
  assert.match(step2Html, /This notice already requested a push/);
  assert.match(step2Html, /Show again to previous readers/);
  assert.doesNotMatch(step2Html, /data-adm-sel="timing"/);
  assert.doesNotMatch(step2Html, /admsavedraft/);

  ctx.sheet.draft.reannounce = true;
  actions.admstep();
  const step3Html = ctx.adminSheet();
  assert.match(step3Html, />Save changes<\/button>/);
  assert.match(step3Html, /Update live announcement immediately/);
  assert.doesNotMatch(step3Html, /admsavedraft/);

  actions.admsavedraft();
  assert.equal(requests.length, 0);

  actions.admsaveann();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].op, "save");
  assert.equal(requests[0].data.id, "live1");
  assert.equal(requests[0].data.version, 2);
  assert.equal(requests[0].data.mode, "publish");
  assert.equal(requests[0].data.title, "Edited Live Notice");
  assert.equal(requests[0].data.sendPush, false);
  assert.equal(requests[0].data.reannounce, true);
});

test("special events config toggles Christmas, schedules date windows, and supports custom events", async () => {
  const { loadSim } = await import("../tools/load-sim.mjs");
  const sim = loadSim({ strict: true });

  // Christmas defaults to disabled so regular map loads without winter flash
  assert.equal(sim.run(`santaFor("2026-12-18")`), false);
  assert.equal(sim.run(`santaFor("2026-12-19")`), false);
  assert.equal(sim.run(`anyEventFeatureActive("festiveMap", "2026-12-25")`), false);
  assert.equal(sim.run(`anyEventFeatureActive("festiveHats", "2026-12-25")`), false);
  assert.equal(sim.run(`isEventActive("new_year", "2027-01-01")`), false);
  assert.equal(sim.run(`isEventActive("easter", "2027-03-28")`), false);

  // Disabling Christmas turns off Santa, snowy map, and festive hats immediately
  sim.run(`applyEventConfig({ christmas: { enabled: false, startDate: "2026-12-19", endDate: "" } })`);
  assert.equal(sim.run(`santaFor("2026-12-25")`), false);
  assert.equal(sim.run(`anyEventFeatureActive("festiveMap", "2026-12-25")`), false);
  assert.equal(sim.run(`anyEventFeatureActive("festiveHats", "2026-12-25")`), false);
  assert.equal(sim.run(`eventStatusOn(ACTIVE_EVENTS.christmas, "2026-12-25")`), "disabled");

  // Scheduling Christmas for next year with start & end dates + sub-feature toggle
  sim.run(`applyEventConfig({
    christmas: { enabled: true, startDate: "2027-12-19", endDate: "2027-12-26", features: { santaBoss: false, festiveMap: true, festiveHats: true } },
    new_year: { enabled: true, startDate: "2026-12-31", endDate: "2027-01-02" },
    easter: { enabled: true, startDate: "2027-03-26", endDate: "2027-03-29" },
    winter_july: { name: "Winter in July", summary: "Mid-year snow!", enabled: true, startDate: "2027-07-01", endDate: "2027-07-07", features: { festiveMap: true } }
  })`);
  assert.equal(sim.run(`eventStatusOn(ACTIVE_EVENTS.christmas, "2027-12-18")`), "scheduled");
  assert.equal(sim.run(`eventStatusOn(ACTIVE_EVENTS.christmas, "2027-12-25")`), "active");
  assert.equal(sim.run(`eventStatusOn(ACTIVE_EVENTS.christmas, "2027-12-27")`), "ended");
  assert.equal(sim.run(`santaFor("2027-12-25")`), false);
  assert.equal(sim.run(`anyEventFeatureActive("festiveMap", "2027-12-25")`), true);
  assert.equal(sim.run(`isEventActive("new_year", "2027-01-01")`), true);
  assert.equal(sim.run(`isEventActive("new_year", "2027-01-03")`), false);
  assert.equal(sim.run(`isEventActive("easter", "2027-03-28")`), true);
  assert.equal(sim.run(`anyEventFeatureActive("festiveMap", "2027-07-03")`), true);
  assert.equal(sim.run(`anyEventFeatureActive("festiveMap", "2027-07-08")`), false);

  // Validation catches bad dates, reversed ranges, and unnamed custom events
  assert.ok(sim.run(`validateEventConfig({ christmas: { enabled: true, startDate: "2027-12-26", endDate: "2027-12-19" } }).errors.length > 0`));
  assert.ok(sim.run(`validateEventConfig({ christmas: { enabled: true, startDate: "2027-02-30", endDate: "" } }).errors.length > 0`));
  assert.ok(sim.run(`validateEventConfig({ custom_1: { name: "   ", enabled: true, startDate: "", endDate: "" } }).errors.length > 0`));
  assert.ok(sim.run(`validateEventConfig({ "BAD ID!": { name: "Oops", enabled: true } }).errors.length > 0`));
});

test("server getEventsConfig and saveEventsConfig enforce validation and optimistic versioning", async () => {
  const { getEventsConfig, saveEventsConfig } = await import("../functions/lib/admin.js");
  const store = new Map();
  const db = {
    collection: col => ({
      doc: id => {
        const key = `${col}/${id}`;
        return {
          key,
          get: async () => ({ exists: store.has(key), data: () => store.get(key) }),
        };
      },
    }),
    runTransaction: async fn => fn({
      get: async ref => ({ exists: store.has(ref.key), data: () => store.get(ref.key) }),
      set: (ref, doc) => { store.set(ref.key, structuredClone(doc)); },
    }),
  };

  const initial = await getEventsConfig(db);
  assert.equal(initial.version, 0);
  assert.equal(initial.events.christmas.enabled, false);

  const saved = await saveEventsConfig(db, {
    version: 0,
    events: {
      christmas: { enabled: false, startDate: "2026-12-19", endDate: "2026-12-26", features: { santaBoss: true, festiveMap: true, festiveHats: true } },
      easter: { enabled: true, startDate: "2027-03-26", endDate: "2027-03-29" },
    },
  }, "admin@example.com");
  assert.equal(saved.version, 1);
  assert.equal(saved.events.christmas.enabled, false);
  assert.equal(saved.events.easter.enabled, true);
  assert.equal(saved.updatedBy, "admin@example.com");

  // Stale version fails
  await assert.rejects(() => saveEventsConfig(db, { version: 0, events: {} }, "admin@example.com"), /Refresh and try again/);
});

test("balance portal covers castle/Santa/contract gold, item scale, and all T3b/ultimate skill effects", async () => {
  const { loadSim } = await import("../tools/load-sim.mjs");
  const sim = loadSim({ strict: true });

  const mustExist = [
    "ECON.CASTLE_KILL_GOLD", "ECON.SANTA_GOLD_BASE", "ECON.SANTA_GOLD_PER_DAY",
    "ECON.CATCHUP_GOLD_BASE", "ECON.CATCHUP_GOLD_EXTRA",
    "GOLD_KILL.militia", "GOLD_KILL.summon", "GOLD_KILL.guard",
    "CONTRACT_PAY.1.gold", "CONTRACT_PAY.2.gold", "CONTRACT_PAY.3.gold",
    "CONTRACT_PAY.1.pts", "CONTRACT_PAY.2.pts", "CONTRACT_PAY.3.pts",
    "CONTRACT_VAL.butcher", "CONTRACT_VAL.stand", "CONTRACT_VAL.siegework",
    "CONTRACT_VAL.hill", "CONTRACT_VAL.headhunter", "CONTRACT_VAL.raze", "CONTRACT_VAL.deathless", "CONTRACT_VAL.brawler", "CONTRACT_VAL.warmonger", "CONTRACT_VAL.warmongerStep",
    "CONTRACT_VAL.hunt", "CONTRACT_VAL.sack", "CONTRACT_VAL.topple",
    "TWIST.MARKET", "TWIST.BLOODMOON", "TWIST.SIEGE", "TWIST.IRON", "TWIST.HILL", "TWIST.GOLDRUSH", "TWIST.GLORY",
    "BLESS.siege", "BLESS.siegeDr", "BLESS.furyMs", "BLESS.furyAs",
    "BLESS.bastionHp", "BLESS.bastionDmg", "BLESS.arcaneHp", "BLESS.arcaneCd",
    "BLESS.undyingHp", "BLESS.undyingDmg", "BLESS.undyingDr",
    "HERO.XP_PER_LVL", "HERO.MIN_GAIN_V2", "HERO.XP_CAP_V2",
    "ECON.HERO_GUARD", "ECON.MAGIC_VS_FORT", "ECON.HOLD_END", "ECON.SD_AT",
    "ITEM.ITEM_X", "ITEM.RAPIER_SEEK_R", "MERC.MERC_ARRIVE",
    "SKILL_FX.fortressDur", "SKILL_FX.meteorDmg", "SKILL_FX.meteorCastle",
    "SKILL_FX.rainDmg", "SKILL_FX.dragonDmg", "SKILL_FX.wolfHp", "SKILL_FX.bfuryAtkMul",
    "AVATAR_V5.dur", "AVATAR_V5.splash",
  ];
  for (const k of mustExist) {
    assert.ok(sim.run(`Boolean(BALANCE_FIELD_MAP[${JSON.stringify(k)}])`), `missing balance field: ${k}`);
  }
  // Every T3b side talent and every T4 ultimate (except Barricade & Minefield which scales from Spike Trap/Walls) has editable fields
  const uncovered = sim.run(`(() => {
    const out = [];
    for (const cls of Object.keys(TREES)) {
      TREES[cls].forEach((tr, bi) => {
        for (const ni of [4, 5]) {
          const n = tr.nodes[ni];
          if (cls === "archer" && bi === 1 && ni === 5) continue;
          const fs = BALANCE_FIELDS.filter(f => f.cls === cls && f.bi === bi && f.ni === ni && !f.key.endsWith(".cd"));
          if (!fs.length) out.push(cls + "." + bi + "." + ni + ":" + n.name);
        }
      });
    }
    return out;
  })()`);
  assert.deepEqual([...uncovered], [], "uncovered T3b/ultimate nodes: " + uncovered.join(", "));

  // Applying and resetting overrides works cleanly
  sim.run(`applyBalanceOverrides({ "ECON.CASTLE_KILL_GOLD": 200, "CONTRACT_PAY.3.gold": 250, "SKILL_FX.meteorDmg": 800, "ITEM.ITEM_X": 1.25, "BLESS.siege": 1.75, "BLESS.undyingHp": 0.4, "CONTRACT_VAL.butcher": 12, "CONTRACT_VAL.stand": 120, "TWIST.MARKET": 0.6, "TWIST.GLORY": 2 })`);
  assert.equal(sim.run(`CASTLE_KILL_GOLD`), 200);
  assert.equal(sim.run(`CONTRACT_PAY[3].gold`), 250);
  assert.equal(sim.run(`SKILL_FX.meteorDmg`), 800);
  assert.equal(sim.run(`ITEM_X`), 1.25);
  assert.equal(sim.run(`BLESS_SIEGE`), 1.75);
  assert.equal(sim.run(`BLESS_UNDYING_HP`), 0.4);
  assert.match(sim.run(`BLESSINGS.siege[1]`), /\+75% damage/);
  assert.match(sim.run(`BLESSINGS.undying[1]`), /below 40% health/);
  assert.equal(sim.run(`CONTRACT_VAL.butcher`), 12);
  assert.equal(sim.run(`CONTRACTS.butcher.text()`), "Cut down 12 enemy soldiers.");
  assert.equal(sim.run(`CONTRACTS.butcher.check({ ukills: 10 })`), false);
  assert.equal(sim.run(`CONTRACTS.butcher.check({ ukills: 12 })`), true);
  assert.equal(sim.run(`CONTRACTS.stand.text()`), "Keep your castle standing until 2:00.");
  assert.equal(sim.run(`TWISTS.market.note`), "Items in the shop cost 40% less.");
  assert.equal(sim.run(`TWISTS.glory.note`), "Completed contracts pay +2 bonus points.");
  sim.run(`applyBalanceOverrides(null)`);
  assert.equal(sim.run(`CASTLE_KILL_GOLD`), 35);
  assert.equal(sim.run(`CONTRACT_PAY[3].gold`), 160);
  assert.equal(sim.run(`SKILL_FX.meteorDmg`), 600);
  assert.equal(sim.run(`ITEM_X`), 1.15);
  assert.equal(sim.run(`BLESS_SIEGE`), 1.5);
  assert.equal(sim.run(`BLESS_UNDYING_HP`), 0.5);
  assert.match(sim.run(`BLESSINGS.siege[1]`), /\+50% damage/);
  assert.match(sim.run(`BLESSINGS.undying[1]`), /below half health/);
  assert.equal(sim.run(`CONTRACT_VAL.butcher`), 8);
  assert.equal(sim.run(`CONTRACTS.butcher.text()`), "Cut down 8 enemy soldiers.");
  assert.equal(sim.run(`CONTRACTS.stand.text()`), "Keep your castle standing until 2:30.");
  assert.equal(sim.run(`TWISTS.market.note`), "Items in the shop cost 25% less.");
  assert.equal(sim.run(`TWISTS.glory.note`), "Completed contracts pay +1 bonus point.");
});

test("battle goldBreak sums exactly to each lord's battle gold across kills, bounties, hill, and Santa", async () => {
  const { loadSim } = await import("../tools/load-sim.mjs");
  const { GOLDEN_SCRIPTS } = await import("../tools/golden.mjs");
  const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });
  const check = sim.run(`(() => {
    const { res } = runGoldenCase(3, false);
    const mismatches = [];
    for (const r of res.results) {
      const gb = (res.goldBreak && res.goldBreak[r.pid]) || {};
      const sum = Object.values(gb).reduce((a, b) => a + b, 0);
      if (sum !== r.gold) mismatches.push({ pid: r.pid, gold: r.gold, sum, gb });
    }
    return { n: res.results.length, mismatches, sample: res.goldBreak[res.results[0].pid] };
  })()`);
  assert.ok(check.n >= 2);
  assert.deepEqual([...check.mismatches], []);
});

test("Paladin and Necromancer are off by default, toggle via Admin Special Events, and remain visible in Admin Balance Portal", async () => {
  const { loadSim } = await import("../tools/load-sim.mjs");
  const sim = loadSim({ strict: true });
  const fs = await import("node:fs");
  const adminBalSrc = fs.readFileSync(new URL("../js/ui/sheets/adminBalance.js", import.meta.url), "utf8");
  assert.match(adminBalSrc, /\["paladin",\s*"Paladin"\]/, "Paladin tab must appear in Admin Balance Portal");
  assert.match(adminBalSrc, /\["necromancer",\s*"Necromancer"\]/, "Necromancer tab must appear in Admin Balance Portal");

  const r = sim.run(`(() => {
    applyEventConfig(null);
    const offList = enabledClasses("2026-12-29");
    const palFieldsOff = BALANCE_FIELDS.filter(f => f.cls === "paladin").length;
    const necFieldsOff = BALANCE_FIELDS.filter(f => f.cls === "necromancer").length;
    applyEventConfig({ new_heroes: { enabled: true, features: { allowPaladin: true, allowNecromancer: false } } });
    const palOnly = enabledClasses("2026-12-29");
    applyEventConfig({ new_heroes: { enabled: true, features: { allowPaladin: true, allowNecromancer: true } } });
    const bothOn = enabledClasses("2026-12-29");
    applyEventConfig(null);
    return { offList, palFieldsOff, necFieldsOff, palOnly, bothOn };
  })()`);
  assert.deepEqual([...r.offList], ["warrior", "mage", "archer", "shaman", "rogue"]);
  assert.ok(r.palFieldsOff > 20, "Paladin skill/stat fields remain exposed in Balance Portal while off");
  assert.ok(r.necFieldsOff > 20, "Necromancer skill/stat fields remain exposed in Balance Portal while off");
  assert.deepEqual([...r.palOnly], ["warrior", "mage", "archer", "shaman", "rogue", "paladin"]);
  assert.deepEqual([...r.bothOn], ["warrior", "mage", "archer", "shaman", "rogue", "paladin", "necromancer"]);
});

test("War Modes and Custom Maps are off by default, toggle via Admin Special Events, and stay open to owner accounts", async () => {
  const { loadSim } = await import("../tools/load-sim.mjs");
  const sim = loadSim({ strict: true });

  const r = sim.run(`(() => {
    applyEventConfig(null);
    const defaultModes = enabledModes("2027-01-01");
    const defaultMaps = enabledMapsForMode("classic", "2027-01-01");
    applyEventConfig({ modes_and_maps: { enabled: true, features: { allowWarModes: true, allowCustomMaps: false } } });
    const modesNoMaps = enabledModes("2027-01-01");
    const mapsWhileOff = enabledMapsForMode("classic", "2027-01-01");
    applyEventConfig({ modes_and_maps: { enabled: true, features: { allowWarModes: true, allowCustomMaps: true } } });
    const allModes = enabledModes("2027-01-01");
    const allMaps = enabledMapsForMode("classic", "2027-01-01");
    applyEventConfig(null);
    return { defaultModes, defaultMaps, modesNoMaps, mapsWhileOff, allModes, allMaps };
  })()`);
  assert.deepEqual([...r.defaultModes], ["classic"]);
  assert.deepEqual([...r.defaultMaps], ["classic"]);
  assert.ok(r.modesNoMaps.includes("ranked_climb") && !r.modesNoMaps.includes("twosides"), "Two Sides requires custom maps");
  assert.deepEqual([...r.mapsWhileOff], ["classic"]);
  assert.ok(r.allModes.includes("twosides") && r.allModes.includes("ranked_climb"));
  assert.ok(r.allMaps.includes("timberwall") && r.allMaps.includes("organic3"));

  // Verify UI owner-only helpers in js/replay/flow.js
  const fs = await import("node:fs");
  const vm = await import("node:vm");
  const flowSrc = fs.readFileSync(new URL("../js/replay/flow.js", import.meta.url), "utf8");
  const helperStart = flowSrc.indexOf("function isOwnerAccount()");
  const helperEnd = flowSrc.indexOf("// ----- hero selection screen -----");
  assert.ok(helperStart > 0 && helperEnd > helperStart, "owner helper block exists in flow.js");
  const helperSrc = flowSrc.slice(helperStart, helperEnd);
  const ctx = {
    window: { DS: { isOwner: () => false } },
    DS: { isOwner: () => false },
    CLASSES: { warrior: {}, mage: {}, archer: {}, shaman: {}, rogue: {}, paladin: {}, necromancer: {} },
    MODE_IDS: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
    enabledClasses: () => ["warrior", "mage", "archer", "shaman", "rogue"],
    enabledModes: () => ["classic"],
    enabledMapsForMode: () => ["classic"],
    mapsForMode: () => ["classic", "timberwall", "organic3"],
  };
  vm.createContext(ctx);
  vm.runInContext(helperSrc, ctx);
  assert.deepEqual(ctx.selectableClasses(), ["warrior", "mage", "archer", "shaman", "rogue"]);
  assert.deepEqual(ctx.selectableModes(), ["classic"]);
  assert.deepEqual(ctx.selectableMapsForMode("classic"), ["classic"]);
  ctx.DS.isOwner = ctx.window.DS.isOwner = () => true;
  assert.ok(ctx.selectableClasses().includes("paladin") && ctx.selectableClasses().includes("necromancer"));
  assert.ok(ctx.selectableModes().includes("twosides") && ctx.selectableModes().includes("ranked_climb"));
  assert.ok(ctx.selectableMapsForMode("classic").includes("timberwall"));
});

test("Consolidated v2.0 patch notes and What's New omit unreleased heroes, maps, and modes", async () => {
  const fs = await import("node:fs");
  const infoSrc = fs.readFileSync(new URL("../js/ui/sheets/info.js", import.meta.url), "utf8");
  const newsSrc = fs.readFileSync(new URL("../js/ui/sheets/news.js", import.meta.url), "utf8");
  const patchStart = infoSrc.indexOf("const PATCHES = [");
  const v151Start = infoSrc.indexOf('v: "v1.51');
  assert.ok(patchStart > 0 && v151Start > patchStart);
  const v20Block = infoSrc.slice(patchStart, v151Start);
  assert.match(v20Block, /v2\.0 · Major Balance & War Rework/);
  assert.match(v20Block, /\["4-Tier Item Shop",/);
  assert.doesNotMatch(v20Block, /Paladin|Necromancer|Timberwall|Three Trails|Linear Ladder|Figure-8|Ranked Climb|Two Sides|Rich vs Poor|Parallel Battlefronts/i);

  const relStart = newsSrc.indexOf("const RELEASES = [");
  const rel151 = newsSrc.indexOf('id: "1.51"');
  assert.ok(relStart > 0 && rel151 > relStart);
  const rel20Block = newsSrc.slice(relStart, rel151);
  assert.match(rel20Block, /id: "2\.0"/);
  assert.doesNotMatch(rel20Block, /Paladin|Necromancer|Timberwall|Two Sides|Ranked Climb|Parallel Battlefronts|Anti-Heal/i);
});

test("announcement CTA links support targeting a specific patch notes version", async () => {
  const rows = {}, db = database(rows), send = async () => {};
  await saveAnnouncement(db, send, { ...draft, id: "patchver1", mode: "publish", timing: "now", sendPush: false, ctaTarget: "patch:v2.0", ctaLabel: "Read v2.0" });
  assert.equal(rows["announcements/patchver1"].ctaTarget, "patch:v2.0");
  await saveAnnouncement(db, send, { ...draft, id: "patchver2", mode: "publish", timing: "now", sendPush: false, ctaTarget: "patch:v1.50.7" });
  assert.equal(rows["announcements/patchver2"].ctaTarget, "patch:v1.50.7");
  for (const bad of ["patch:", "patch:bad", "patch:v2.0/x", "patch:v2"]) {
    await saveAnnouncement(db, send, { ...draft, id: "patchbad_" + bad.replace(/[^a-z0-9]/gi, ""), mode: "publish", timing: "now", sendPush: false, ctaTarget: bad });
    assert.equal(rows["announcements/patchbad_" + bad.replace(/[^a-z0-9]/gi, "")].ctaTarget, "");
  }

  // Client editor round-trip + anncta action + patchSheet focus markup
  const { ctx, actions } = portal();
  ctx.PATCHES = [
    { v: "v2.0 · Major Balance & War Rework", date: "2027-01-01", size: "large", large: ["Big changes"] },
    { v: "v1.51 · Live battles", date: "2026-12-23", size: "large", large: ["Live watching"] },
  ];
  ctx.sheet = {
    type: "admin", owner: "staff", tab: "notifs", loading: false,
    data: { announcements: [{ id: "ann1", status: "published", version: 2, title: "Update", body: "See notes", ctaTarget: "patch:v1.51", ctaLabel: "See v1.51" }] },
  };
  ctx.adminEdit("ann1");
  assert.equal(ctx.sheet.draft.ctaTarget, "patch");
  assert.equal(ctx.sheet.draft.ctaPatch, "v1.51");
  const payload = ctx.adminPayload(ctx.sheet.draft);
  assert.equal(payload.ctaTarget, "patch:v1.51");
  assert.equal("ctaPatch" in payload, false);
  assert.equal(ctx.admLinkLabel("patch:v1.51"), "View patch notes · v1.51 · Live battles");

  // Clicking the CTA button opens Patch Notes focused on v1.51
  let marked = null;
  ctx.markCustomAnnSeen = id => { marked = id; };
  actions.anncta("patch:v1.51", "ann1");
  assert.equal(marked, "ann1");
  assert.deepEqual({ ...ctx.sheet }, { type: "patch", focusPatch: "v1.51", highlightPatch: "v1.51" });

  // patchSheet marks entries with data-patch and highlights only the linked version
  const infoSrc = fs.readFileSync(new URL("../js/ui/sheets/info.js", import.meta.url), "utf8");
  const pStart = infoSrc.indexOf("function patchVersionKey");
  const pEnd = infoSrc.indexOf("function goldSheet()");
  vm.runInContext(infoSrc.slice(pStart, pEnd), ctx);
  const html = ctx.patchSheet();
  assert.match(html, /class="patch-entry" data-patch="v2\.0"/);
  assert.match(html, /class="patch-entry patch-focus" data-patch="v1\.51"/);

  // Plain "patch" still opens the top without focus
  actions.anncta("patch", "ann1");
  assert.deepEqual({ ...ctx.sheet }, { type: "patch" });
});

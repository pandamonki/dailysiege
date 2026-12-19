import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// Inject only the service adapters and expose the startup refresh in a private
// VM. The registration, queue, sign-out and state functions are the real ones.
const source = fs.readFileSync(new URL("../js/net/backend-firebase.js", import.meta.url), "utf8")
  .replace("let fb = null, auth = null, fs = null,", "let {fb, auth, fs} = services; let ")
  .replace(/\}\)\(\);\s*$/, "DS.refresh = async () => { refreshPush(); await pushQueue; }; })();");
const tick = () => new Promise(resolve => setImmediate(resolve));

function device() {
  const store = new Map(), messages = [], writes = [];
  const state = { token: "phone1", deletes: 0, signouts: 0, prompts: 0, accept: false };
  const messaging = {
    async getToken() { return state.token; },
    async deleteToken() {
      state.deletes++;
      if (state.failDelete) throw new Error("Messaging unavailable");
      state.token = "phone" + (state.deletes + 1);
      return true;
    },
  };
  const services = {
    fb: { messaging: () => messaging, firestore: { FieldValue: { arrayUnion: add => ({ add }), arrayRemove: remove => ({ remove }) } } },
    auth: { signOut: async () => { state.signouts++; ctx.DS.user = null; } },
    fs: { collection: name => {
      assert.equal(name, "users");
      return { doc: uid => ({ set: async ({ fcmTokens }) => {
        writes.push({ uid, ...fcmTokens });
        if (state.failWrite) throw new Error("Write failed");
        if (state.pause) await state.pause;
      } }) };
    } },
  };
  const ctx = vm.createContext({
    services, DS_VAPID_KEY: "test", document: { addEventListener() {} }, navigator: { serviceWorker: {} },
    PWA: { isIOS: () => false, ready: async () => ({}) }, PushManager: {}, setTimeout, clearTimeout,
    localStorage: { getItem: key => store.get(key) ?? null, removeItem: key => store.delete(key), setItem: (key, value) => store.set(key, value) },
    Notification: { permission: "granted", requestPermission: async () => ctx.Notification.permission },
    confirm: () => { state.prompts++; return state.accept; }, toast: text => messages.push(text),
  });
  ctx.window = ctx;
  vm.runInContext(source, ctx);
  ctx.DS.user = { uid: "A" };
  return { ds: ctx.DS, ctx, writes, state, store, messages };
}

test("device alerts reflect browser permissions and require opt-in per account", async () => {
  const { ds, ctx, writes, state, store } = device();
  assert.equal(ds.pushState(), "ask");
  ctx.Notification.permission = "denied";
  assert.equal(ds.pushState(), "blocked");
  await ds.enablePush();
  assert.equal(writes.length, 0);
  ctx.Notification.permission = "granted";
  await ds.enablePush();
  assert.equal(ds.pushState(), "on");
  ds.user = { uid: "B" };
  assert.equal(ds.pushState(), "pending");
  await ds.refresh();
  assert.equal(state.deletes, 1);
  assert.equal(store.has("ds.push"), false);
  assert.equal(ds.pushState(), "ask");
  assert.deepEqual(writes, [{ uid: "A", add: "phone1" }]);
  await ds.enablePush();
  assert.deepEqual(writes.at(-1), { uid: "B", add: "phone2" });
  assert.equal(ds.pushState(), "on");
});

test("both disconnection services run, failure stays pending, and a retry never re-enables alerts", async () => {
  for (const failure of ["failDelete", "failWrite"]) {
    const { ds, writes, state, store } = device();
    await ds.enablePush();
    state[failure] = true;
    assert.equal(await ds.disablePush(), false);
    assert.deepEqual(writes.at(-1), { uid: "A", remove: "phone1" });
    assert.equal(state.deletes, 1);
    assert.equal(ds.pushState(), "pending");
    assert.ok(ds.pushError);
    assert.equal(store.get("ds.push"), "phone1");
    state[failure] = false;
    assert.equal(await ds.disablePush(), true);
    assert.equal(ds.pushState(), "ask");
    assert.equal(ds.pushError, "");
    await ds.refresh();
    assert.equal(writes.filter(w => w.add).length, 1);
  }
});

test("sign-out waits for disconnection and asks before leaving a failed cleanup", async () => {
  const { ds, state, store, writes } = device();
  await ds.enablePush();
  state.failDelete = true;
  await ds.signOut();
  assert.equal(state.prompts, 1);
  assert.equal(state.signouts, 0);
  assert.equal(ds.pushState(), "pending");
  state.failDelete = false;
  await ds.signOut();
  assert.equal(state.signouts, 1);
  assert.equal(ds.pushState(), "off");
  assert.equal(store.has("ds.pushUid"), false);
  assert.deepEqual(writes.at(-1), { uid: "A", remove: "phone1" });
});

test("failed registration stays off, and a switched account cannot inherit an in-flight registration", async () => {
  const { ds, state, writes, store } = device();
  state.failWrite = true;
  await ds.enablePush();
  assert.equal(store.has("ds.push"), false);
  assert.equal(ds.pushState(), "ask");
  state.failWrite = false;
  let finish;
  state.pause = new Promise(resolve => { finish = resolve; });
  const enabling = ds.enablePush();
  await tick();
  ds.user = { uid: "B" };
  finish();
  await enabling;
  assert.equal(state.deletes, 1);
  assert.equal(store.has("ds.push"), false);
  assert.equal(ds.pushState(), "ask");
  assert.equal(writes.some(w => w.uid === "B"), false);
});

test("rotation replaces only the current device and sign-out serializes with a pending write", async () => {
  const { ds, state, writes } = device();
  await ds.enablePush();
  state.token = "replacement";
  let finish;
  state.pause = new Promise(resolve => { finish = resolve; });
  const rotating = ds.refresh();
  await tick();
  const leaving = ds.signOut();
  await tick();
  assert.equal(state.signouts, 0);
  finish();
  await Promise.all([rotating, leaving]);
  assert.equal(state.signouts, 1);
  assert.deepEqual(writes, [
    { uid: "A", add: "phone1" }, { uid: "A", add: "replacement" },
    { uid: "A", remove: "phone1" }, { uid: "A", remove: "replacement" },
  ]);
});

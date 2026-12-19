import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const music = readFileSync(new URL("../js/audio/music.js", import.meta.url), "utf8");

// Model WebKit interruptions and gestures without playing anything on the host device.
function game({ ios = true, session = { type: "auto" }, muted = false } = {}) {
  const events = {}, resumes = [];
  const storage = new Map(muted ? [["ds.muted", "1"]] : []);
  const listen = (name, fn) => { events[name] = fn; };
  const document = { hidden: false, addEventListener: listen };
  let ac;
  class AudioContext {
    constructor() { ac = this; }
    state = "suspended";
    currentTime = 0;
    createGain() {
      return { context: this, connect() {}, gain: { cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } };
    }
    async resume() { resumes.push(session?.type); this.state = "running"; }
    async suspend() { this.state = "suspended"; }
  }
  const api = runInNewContext(music + "\nMUSIC", {
    window: { AudioContext },
    document, navigator: { audioSession: session }, PWA: { isIOS: () => ios },
    TRACKS: {}, addEventListener: listen, removeEventListener: name => { delete events[name]; },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    setInterval() {},
  });
  api.sync();
  return { api, ac, session, resumes, tap: () => events.touchend?.(), hide: flag => { document.hidden = flag; events.visibilitychange(); } };
}

test("iOS requests media playback on tap and recovers after a headphone interruption", async () => {
  const g = game();
  assert.equal(g.session.type, "auto");
  await g.tap();
  assert.deepEqual(g.resumes, ["playback"]);
  g.ac.state = "interrupted";
  await g.tap();
  assert.equal(g.ac.state, "running");
  assert.deepEqual(g.resumes, ["playback", "playback"]);
  g.hide(true);
  await g.tap();
  assert.equal(g.session.type, "auto");
  assert.equal(g.ac.state, "suspended");
  g.hide(false);
  assert.equal(g.session.type, "playback");
  assert.equal(g.ac.state, "running");
});

test("muted games release playback until music or effects are enabled", async () => {
  const g = game({ muted: true });
  await g.tap();
  assert.equal(g.session.type, "auto");
  assert.equal(g.resumes.length, 0);
  g.api.toggleMute();
  assert.equal(g.session.type, "playback");
  assert.equal(g.api.effectsOutput().context, g.ac);
  g.api.toggleMute();
  assert.equal(g.api.effectsOutput(), null);
  assert.equal(g.session.type, "auto");
  g.api.setVol(50);
  assert.equal(g.session.type, "playback");
  g.api.setVol(0);
  g.api.toggleSfx();
  assert.equal(g.session.type, "auto");
  g.api.toggleSfx();
  assert.equal(g.session.type, "playback");
});

test("other devices and browsers without writable audio sessions can still play", async () => {
  const blocked = { get type() { return "auto"; }, set type(value) { throw new Error("blocked " + value); } };
  for (const opts of [{ ios: false }, { session: null }, { session: blocked }]) {
    const g = game(opts);
    await g.tap();
    assert.equal(g.ac.state, "running");
    if (g.session) assert.equal(g.session.type, "auto");
  }
});

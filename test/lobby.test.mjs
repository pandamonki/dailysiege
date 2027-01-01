import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { ROOT } from "../tools/load-sim.mjs";

const require = createRequire(import.meta.url);

function lobby({ started = false } = {}) {
  const ids = ["rowan", "willow", "hazel", "fern", "sage"];
  const players = Object.fromEntries(ids.map((id, i) => [id, { nick: id, joinedAt: i, fromWeek: i > 2 ? "2126-12-01" : "0000-00-00" }]));
  const cfg = { host: "rowan", lobby: true, tz: "UTC", lockHour: 22, war: 3, maxPlayers: 4 };
  if (started) Object.assign(cfg, { startDate: "2126-11-20", planDay: "2126-11-20", clockWar: 3 });
  else { delete players.fern; delete players.sage; players.bot = { bot: true }; }
  const LIVE = { uid: "rowan", config: cfg, players, db: { serverBattles: true } };
  const DS = { gameId: "rowans-group", isHost: () => LIVE.uid === cfg.host, warAccounts: async () => ids.map(uid => ({ uid })) };
  const g = { LIVE, DS, window: { DS }, sheet: null, MAX_LORDS: 12, DEFAULT_LORDS: 10, esc: String, head: (_, t) => t,
    rosterFor: () => ids.slice(0, 3).filter(uid => !players[uid].left).map(uid => ({ ...players[uid], uid })),
    lordLabel: p => p?.nick, nameOf: uid => uid, toast() {}, render() {}, liveChanged() {},
    openSheet(type, extra) { g.sheet = { type, parentSheet: g.sheet, ...extra }; } };
  vm.createContext(g);
  for (const f of ["clock", "lobby"]) vm.runInContext(readFileSync(`${ROOT}/js/net/${f}.js`, "utf8"), g);
  g.select = (warField, value) => g.warInput({ dataset: { warField }, value });
  return g;
}

test("war names, roles and schedule stay on paper beside fixed actions", () => {
  const g = lobby();
  g.DS.wars = [{ id: "other", host: "Piper", war: 2, status: "Registration open" }];
  g.LIVE.config.name = "Boys War";
  const wars = g.warsSheet();
  assert.match(wars, /<b>Boys War · War 3<\/b><small>Current · Registration · Host/);
  assert.match(wars, /<b>Piper’s war · War 2<\/b><small>Registration open · Player/);
  assert.deepEqual([...wars.matchAll(/data-act="warselect" data-v="([^"]+)"[^>]*>(.*?)<\/button>/g)].map(m => m.slice(1)),
    [["rowans-group", "Open"], ["other", "Open"]]);
  g.openWarPanel("host");
  const host = g.warPanelSheet();
  assert.match(host, /<small>Boys War · 10pm · UTC<\/small>/);
  assert.match(host, /data-v="schedule"[^>]*>Edit<\/button>/);
  assert.match(host, /data-v="players"[^>]*>Manage<\/button>/);
});

test("war setup keeps a changed hour through redraws and starts only with saved settings", async () => {
  const g = lobby(), c = g.LIVE.config;
  g.DS.saveWarSetup = (_, patch) => Object.assign(c, patch);
  g.openWarPanel("schedule");
  g.select("hour", "20");
  assert.match(g.warPanelSheet(), /value="20" selected/);
  assert.doesNotMatch(g.warPanelSheet(), /Review start/);
  assert.equal(g.canCloseWarSheet(), false);
  g.openWarPanel("start");
  assert.equal(g.sheet.page, "schedule");
  assert.equal(c.lockHour, 22);
  await g.saveWarSetup();
  assert.equal(c.lockHour, 20);
  g.openWarPanel("start");
  assert.match(g.warPanelSheet(), /Saved · 8pm UTC/);
  c.lockHour = 21;
  assert.match(g.warPanelSheet(), /Review expired/);
  await g.saveWarSetup(true);
  assert.equal(c.lobbyEnds, undefined);
});

test("a bot-filled lobby has room for people and a changed roster invalidates review", () => {
  const g = lobby();
  assert.equal(g.warSeats().free, 1);
  assert.match(g.warSeatLabel(g.warSeats()), /1 bot can step aside/);
  g.openWarPanel("start");
  g.LIVE.players.guest = { nick: "Guest" };
  assert.equal(g.warSeats().free, 0);
  assert.equal(g.warPanelValid(g.sheet), false);
});

test("new groups default to scheduled battles even if the current group uses auto-advance", async () => {
  for (const enabled of [false, true]) {
    const g = lobby(); let saved;
    g.LIVE.config.autoStart = true;
    g.DS.createGroup = cfg => { saved = cfg; };
    g.openWarPanel("create");
    assert.match(g.warPanelSheet(), /id="lobbyautostart"/);
    assert.doesNotMatch(g.warPanelSheet(), /id="lobbyautostart"[^>]* checked/);
    if (enabled) g.warInput({ dataset: { warField: "autoStart" }, checked: true, value: "on" });
    await g.saveWarSetup();
    assert.equal(saved.autoStart, enabled);
  }
});

test("the lobby checkbox persists through redraw, Save and Begin, and changes invalidate a review", async () => {
  const g = lobby(), c = g.LIVE.config;
  g.DS.saveWarSetup = (_, patch) => Object.assign(c, patch);
  g.openWarPanel("schedule");
  g.warInput({ dataset: { warField: "autoStart" }, checked: true, value: "on" });
  assert.match(g.warPanelSheet(), /id="lobbyautostart"[^>]* checked/);
  assert.equal(g.canCloseWarSheet(), false);
  assert.doesNotMatch(g.warPanelSheet(), /Review start/);
  await g.saveWarSetup();
  assert.equal(c.autoStart, true);
  g.openWarPanel("start");
  assert.match(g.warPanelSheet(), /Auto-advance on/);
  c.autoStart = false;
  await g.saveWarSetup(true);
  assert.equal(c.lobbyEnds, undefined);
  assert.match(g.warPanelSheet(), /Review expired/);
  g.sheet = null; c.autoStart = true;
  Object.values(g.LIVE.players).forEach(p => { if (!p.bot) p.readyWar = c.war || 1; });
  g.openWarPanel("start");
  await g.saveWarSetup(true);
  assert.ok(c.lobbyEnds);
  assert.equal(c.autoStart, true);
});

test("guests see auto-advance without a control and only human seals count", () => {
  const g = lobby({ started: true });
  Object.assign(g.LIVE, { uid: "hazel", configLoaded: true, playersLoaded: true });
  g.LIVE.config.autoStart = true;
  g.sealPending = () => false; g.isLive = () => true;
  g.rosterFor = () => [{ uid: "hazel" }, { uid: "bot", bot: true, sealedFor: g.LIVE.config.planDay }];
  assert.match(g.gameSheet(), /Auto-advance on/);
  assert.match(g.gameSheet(), /Players sealed<\/small><b>0 of 1/);
  assert.doesNotMatch(g.gameSheet(), /lobbyautostart/);
  g.openWarPanel("schedule");
  assert.match(g.warPanelSheet(), /Review expired/);
  g.LIVE.uid = "rowan"; g.openWarPanel("schedule");
  assert.doesNotMatch(g.warPanelSheet(), /lobbyautostart/);
  assert.equal(Object.hasOwn(g.draftConfig(g.sheet), "autoStart"), false);
});

test("the in-memory host can enable auto-advance at creation, turn it off, and carry it over on restart", async () => {
  const g = lobby(); let saved;
  g.window.DS = null; g.LIVE.isOwner = true; g.LIVE.config = null;
  g.LIVE.db.doc = () => ({ set: cfg => { saved = cfg; } });
  g.joinGame = async () => {};
  g.openWarPanel("create");
  g.warInput({ dataset: { warField: "autoStart" }, checked: true });
  await g.saveWarSetup();
  assert.equal(saved.autoStart, true);
  g.sheet = null; g.openWarPanel("schedule");
  g.warInput({ dataset: { warField: "autoStart" }, checked: false, value: "on" });
  await g.saveWarSetup();
  assert.equal(saved.autoStart, false);
  g.LIVE.config.autoStart = true;
  await g.restartGame();
  assert.equal(saved.autoStart, true);
});

test("castle transfer preserves both chosen IDs across redraws and double taps", async () => {
  const g = lobby({ started: true }), calls = [];
  g.DS.reassignSeat = async (from, to) => { calls.push([from, to]); return true; };
  g.openWarPanel("transfer");
  await g.loadWarAccounts(g.sheet);
  g.select("dsfrom", "hazel"); g.select("dsto", "sage");
  assert.match(g.warPanelSheet(), /value="hazel" selected/);
  assert.match(g.warPanelSheet(), /value="sage" selected/);
  g.warReview("transfer");
  assert.match(g.warPanelSheet(), /From hazel · hazel to sage · sage/);
  g.sheet.parentSheet.dsfrom = "willow"; g.sheet.parentSheet.dsto = "fern";
  await Promise.all([g.confirmWarAction(), g.confirmWarAction()]);
  assert.deepEqual(calls, [["hazel", "sage"]]);
});

test("a castle review expires if the player, target, host or group changes", async () => {
  for (const alter of [g => { g.LIVE.players.hazel.left = true; }, g => { g.LIVE.players.sage.fromWeek = "0000-00-00"; },
    g => { g.DS.isHost = () => false; }, g => { g.DS.gameId = "other"; }, g => { g.LIVE.config.war++; }]) {
    const g = lobby({ started: true });
    g.DS.reassignSeat = () => assert.fail("must not transfer from a stale review");
    g.openWarPanel("transfer");
    await g.loadWarAccounts(g.sheet);
    g.select("dsfrom", "hazel"); g.select("dsto", "sage");
    g.warReview("transfer");
    alter(g);
    assert.match(g.warPanelSheet(), /Review expired/);
    await g.confirmWarAction();
  }
});

test("an invited account can recover a castle even when every seat is occupied", async () => {
  const g = lobby({ started: true });
  g.LIVE.config.maxPlayers = 3;
  delete g.LIVE.players.sage;
  assert.equal(g.warSeats().free, 0);
  g.openWarPanel("transfer"); await g.loadWarAccounts(g.sheet);
  assert.ok(g.transferOptions(g.sheet).to.includes("sage"));
  assert.match(g.warPanelSheet(), /Invited account · sage/);
});

test("group deletion needs the exact group ID on a fresh review", async () => {
  const g = lobby(); let deleted = 0;
  g.DS.deleteWar = () => deleted++;
  g.openWarPanel("life"); g.warReview("delete");
  g.sheet.typed = "wrong";
  await g.confirmWarAction();
  assert.equal(deleted, 0);
  g.sheet.typed = g.DS.gameId;
  await g.confirmWarAction();
  assert.equal(deleted, 1);
});

test("auto-advance minimum wait defaults to off (0), saves from War Setup, and shows cooldown when active", async () => {
  const g = lobby(), c = g.LIVE.config;
  g.DS.saveWarSetup = (_, patch) => Object.assign(c, patch);
  g.openWarPanel("schedule");
  assert.doesNotMatch(g.warPanelSheet(), /id="lobbyautogap"/);
  g.warInput({ dataset: { warField: "autoStart" }, checked: true, value: "on" });
  assert.match(g.warPanelSheet(), /id="lobbyautogap"/);
  await g.saveWarSetup();
  assert.equal(c.autoStart, true);
  assert.equal(c.autoStartGap, 0);

  g.warInput({ dataset: { warField: "autoStartGap" }, value: "4" });
  await g.saveWarSetup();
  assert.equal(c.autoStartGap, 4);
  assert.match(g.autoStartNote(c), /at least 4 hours after the last battle/);

  // Active cooldown on Day 2+ shows cooldown notice; Day 1 ignores resolvedAt
  const day1 = { ...c, startDate: "2026-12-20", planDay: "2026-12-20", resolvedAt: Date.now() - 60000 };
  assert.equal(g.autoStartCooldownUntil(day1), 0);
  const day2 = { ...c, startDate: "2026-12-20", planDay: "2026-12-21", resolvedAt: Date.now() - 60000 };
  assert.ok(g.autoStartCooldownUntil(day2) > Date.now());
  assert.match(g.autoStartNote(day2), /Auto-advance cooldown/);

  // Turning autoStart back off resets autoStartGap to 0
  g.warInput({ dataset: { warField: "autoStart" }, checked: false, value: "off" });
  await g.saveWarSetup();
  assert.equal(c.autoStart, false);
  assert.equal(c.autoStartGap, 0);
});

test("post-war Hall of Fame omits crowns counts, shows war gains, and gates Ready until hero is set", () => {
  const g = lobby();
  const hall = [
    { war: 1, at: 1000, top: [{ pid: "rowan", name: "Rowan", pts: 40 }, { pid: "willow", name: "Willow", pts: 30 }], bronson: { pid: "hazel", name: "Hazel", pts: 5 } },
    { war: 2, at: 2000, top: [{ pid: "willow", name: "Willow", pts: 48 }, { pid: "rowan", name: "Rowan", pts: 42 }, { pid: "hazel", name: "Hazel", pts: 28 }], bronson: { pid: "rowan", name: "Rowan", pts: 10 } },
  ];
  g.LIVE.config.hall = hall;
  g.LIVE.config.war = 3;
  g.WAR_PTS = [3, 2, 1];
  g.CLASSES = { warrior: { name: "Warrior" }, archer: { name: "Archer" } };
  g.S = { cls: "warrior", war: 3, heroWar: 0 };
  g.A = {};
  g.isLive = () => false;
  g.campaignStandings = () => [
    { pid: "willow", name: "Willow", pts: 5, w1: 1, w2: 1, w3: 0 },
    { pid: "rowan", name: "Rowan", pts: 5, w1: 1, w2: 1, w3: 0 },
    { pid: "hazel", name: "Hazel", pts: 1, w1: 0, w2: 0, w3: 1 },
  ];
  g.bronsonStandings = () => [
    { pid: "rowan", name: "Rowan", pts: 1 },
    { pid: "hazel", name: "Hazel", pts: 1 },
  ];
  vm.runInContext(readFileSync(`${ROOT}/js/ui/sheets/warend.js`, "utf8"), g);

  const campHTML = g.campaignBoardRowsHTML(g.campaignStandings());
  assert.doesNotMatch(campHTML, /Crowns|cmedal/, "Overall standings must not show crowns count column");
  assert.match(campHTML, /5<span class="cgain">\+3<\/span>/, "1st place in latest war shows +3 gain");
  assert.match(campHTML, /5<span class="cgain">\+2<\/span>/, "2nd place in latest war shows +2 gain");
  assert.match(campHTML, /1<span class="cgain">\+1<\/span>/, "3rd place in latest war shows +1 gain");

  const bronHTML = g.bronsonBoardRowsHTML(g.bronsonStandings());
  assert.match(bronHTML, /1<span class="cgain">\+1<\/span>/, "Latest war Bronson holder shows +1 gain");

  assert.equal(g.lobbyPageNow(), "hall", "Post-war lobby lands on Hall of Fame page first");
  assert.equal(g.heroSetForWar(g.S), false, "By default no hero is selected for the new war");
  g.S.heroWar = 3;
  assert.equal(g.heroSetForWar(g.S), true, "Hero is set once heroWar matches current war");

  const hostSettings = g.lobbySettingsCardHTML(g.LIVE.config, true);
  assert.match(hostSettings, /data-v="schedule">Change<\/button>/, "Host can change lobby settings");
  assert.match(hostSettings, /data-act="lobbymodeinfo"/, "Settings card includes mode info button");
  assert.doesNotMatch(hostSettings, /class="lmode-rules"/, "Mode rules stay collapsed until info icon is tapped");
  g.LIVE.lobbyModeInfo = true;
  const expandedSettings = g.lobbySettingsCardHTML(g.LIVE.config, true);
  assert.match(expandedSettings, /class="lmode-rules"/, "Tapping mode info shows mode rules");
  g.LIVE.lobbyModeInfo = false;
  const guestSettings = g.lobbySettingsCardHTML(g.LIVE.config, false);
  assert.match(guestSettings, /Host only/, "Non-host sees locked lobby settings");
  assert.doesNotMatch(guestSettings, /data-v="schedule"/, "Non-host has no settings edit button");
});

test("Muster Hall shows Remind unready button with cooldown and hides it when everyone is ready", () => {
  const g = lobby();
  const el = { id: "lobby", innerHTML: "", contains: () => false, querySelector: () => null, scrollTo() {} };
  g.document = { getElementById: id => (id === "lobby" ? el : null), activeElement: null };
  g.MY_COLOR = "#c44";
  g.MY_NAME = "Rowan";
  g.CLASSES = { warrior: { name: "Warrior" } };
  g.S = { cls: "warrior", heroWar: 3, banner: { pat: "solid", em: "none", c1: "#c44", c2: "#fff" } };
  g.gameMode = "friends";
  g.inLobby = () => true;
  g.teamColours = () => ({ rowan: "#c44", willow: "#48c", hazel: "#4a4" });
  g.campaignStandings = () => [];
  g.campaignKing = () => null;
  g.defaultBanner = () => ({ pat: "solid", em: "none", c1: "#c44", c2: "#fff" });
  g.bannerURL = () => "";
  g.spriteURL = () => "";
  g.SEAT_COLORS = ["#c44", "#48c", "#4a4", "#ca4"];
  g.LIVE.players.rowan.readyWar = 3;
  g.LIVE.players.willow.readyWar = 0;
  g.LIVE.players.hazel.readyWar = 0;

  g.renderLobby();
  assert.match(el.innerHTML, /data-act="lobbyremind"[^>]*>Remind unready \(2\)<\/button>/);

  g.LIVE.config.lobbyRemindedAt = Date.now() - 5 * 60000;
  g.renderLobby();
  assert.match(el.innerHTML, /data-act="lobbyremind" disabled>Reminded \(25m\)<\/button>/);

  g.LIVE.config.lobbyRemindedAt = 0;
  g.LIVE.players.willow.readyWar = 3;
  g.LIVE.players.hazel.sitOutWar = 3;
  g.renderLobby();
  assert.doesNotMatch(el.innerHTML, /data-act="lobbyremind"/);
});

test("Muster Hall shows a Bench below lobby seats for sitting-out players", () => {
  const g = lobby();
  const el = { id: "lobby", innerHTML: "", contains: () => false, querySelector: () => null, scrollTo() {} };
  g.document = { getElementById: id => (id === "lobby" ? el : null), activeElement: null };
  g.MY_COLOR = "#c44";
  g.MY_NAME = "Rowan";
  g.CLASSES = { warrior: { name: "Warrior" } };
  g.S = { cls: "warrior", heroWar: 3, banner: { pat: "solid", em: "none", c1: "#c44", c2: "#fff" } };
  g.gameMode = "friends";
  g.inLobby = () => true;
  g.teamColours = () => ({ rowan: "#c44", willow: "#48c", hazel: "#4a4" });
  g.campaignStandings = () => [{ pid: "hazel", pts: 14 }];
  g.campaignKing = () => "hazel";
  g.defaultBanner = () => ({ pat: "solid", em: "none", c1: "#c44", c2: "#fff" });
  g.bannerURL = () => "";
  g.spriteURL = () => "";
  g.SEAT_COLORS = ["#c44", "#48c", "#4a4", "#ca4"];

  g.renderLobby();
  assert.doesNotMatch(el.innerHTML, /class="[^"]*lbench\b/, "Bench is hidden when nobody is sitting out");

  g.LIVE.players.hazel.sitOutWar = 3;
  g.renderLobby();
  assert.match(el.innerHTML, /class="[^"]*lbench\b/, "Bench appears when a player sits out");
  assert.ok(el.innerHTML.indexOf("class=\"lcards\"") < el.innerHTML.indexOf("lbench"), "Bench renders below the lobby seats");
  assert.match(el.innerHTML, /Bench · 1 sitting out/);
  assert.match(el.innerHTML, /lbench-card[\s\S]*hazel[\s\S]*Sitting out/);
  const seatsChunk = el.innerHTML.slice(el.innerHTML.indexOf('class="lcards"'), el.innerHTML.indexOf('lbench'));
  assert.doesNotMatch(seatsChunk, /hazel/, "Sitting-out player is not in the seated list");

  g.LIVE.players.rowan.sitOutWar = 3;
  g.renderLobby();
  assert.match(el.innerHTML, /Bench · 2 sitting out/);
  assert.match(el.innerHTML, /class="lbench-card me"[\s\S]*Rejoin War 3/, "Current player sees Rejoin button on their own bench card");
  assert.doesNotMatch(el.innerHTML, /Take a break/, "Take a break button hides while sitting out");
});

test("remindLobbyUnready notifies only unready humans and enforces cooldown", async () => {
  const { remindLobbyUnready } = require("../functions/lib/notify.js");
  const gameData = { host: "rowan", name: "Boys War", war: 3, lobby: true, maxPlayers: 6 };
  const players = {
    rowan: { nick: "Rowan", readyWar: 3 },
    willow: { nick: "Willow", readyWar: 0 },
    hazel: { nick: "Hazel", readyWar: 3 },
    fern: { nick: "Fern", sitOutWar: 3 },
    sage: { nick: "Sage", left: true },
    pip: { nick: "Pip", pending: true },
    bot_1: { nick: "Bot", bot: true },
  };
  const members = {
    rowan: { seat: "rowan" },
    willow: { seat: "willow" },
    hazel: { seat: "hazel" },
    fern: { seat: "fern" },
    pip: { seat: "pip" },
  };
  const tokens = {
    rowan: ["tok-rowan"],
    willow: ["tok-willow"],
    hazel: ["tok-hazel"],
    fern: ["tok-fern"],
    pip: ["tok-pip"],
  };
  const mkDoc = (id, data) => ({ id, exists: data !== undefined, data: () => data, get: k => data && data[k] });
  const gameRef = {
    id: "boys-war",
    collection: name => {
      const map = name === "players" ? players : members;
      return {
        doc: id => ({ get: async () => mkDoc(id, map[id]) }),
        get: async () => ({ docs: Object.entries(map).map(([id, d]) => mkDoc(id, d)) }),
      };
    },
  };
  const db = {
    collection: name => name === "games"
      ? { doc: () => gameRef }
      : { doc: id => ({ get: async () => mkDoc(id, { fcmTokens: tokens[id] || [] }) }) },
    runTransaction: async fn => fn({
      get: async () => mkDoc("boys-war", gameData),
      update: (_, patch) => Object.assign(gameData, patch),
    }),
  };

  const sentMsgs = [];
  const send = async (token, msg) => { sentMsgs.push({ token, msg }); };
  const t0 = 1_700_000_000_000;
  const res = await remindLobbyUnready(db, "boys-war", "rowan", send, { now: t0 });

  assert.equal(res.notified, 2);
  assert.equal(res.sent, 2);
  assert.deepEqual(sentMsgs.map(s => s.token).sort(), ["tok-pip", "tok-willow"]);
  assert.match(sentMsgs[0].msg.title, /Boys War \(War 3\) ready check/);
  assert.match(sentMsgs[0].msg.body, /Choose your hero and tap Ready, or opt out/);
  assert.equal(gameData.lobbyRemindedAt, t0);

  await assert.rejects(
    () => remindLobbyUnready(db, "boys-war", "rowan", send, { now: t0 + 10 * 60000 }),
    /Try again in 20 min/,
  );

  gameData.lobby = false;
  await assert.rejects(
    () => remindLobbyUnready(db, "boys-war", "rowan", send, { now: t0 + 40 * 60000 }),
    /Registration is already closed/,
  );
});



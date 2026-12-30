// The walkthrough: a robot player plays one practice day in a real browser, tapping the real buttons, and fails if any screen
// throws an error or a button it relies on is missing. It covers what the rules tests can't see: menus, tabs, placing pieces on
// the map, building walls, orders, skills, sealing, the battle replay and the results.
//   npm run build && node tools/walkthrough.mjs [chromium|firefox|webkit ...]
// Add a step here whenever a new screen or feature lands (see CLAUDE.md).
//   WT_DEVICE="iPhone SE (3rd gen)" node tools/walkthrough.mjs   plays on an emulated phone (any name in Playwright's device list)
/* eslint-disable no-undef -- the functions handed to page.evaluate run inside the game page, where these names are its globals */
import { createRequire } from "node:module";
import { preview } from "vite";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = createRequire("/")("playwright"); }

const engines = process.argv.slice(2).length ? process.argv.slice(2) : ["chromium"];
const server = await preview({ preview: { port: 4181, strictPort: true, host: "127.0.0.1" }, logLevel: "silent" });
const base = "http://127.0.0.1:4181/";
let failed = false;

for (const name of engines) {
  const browser = await pw[name].launch(process.env.PW_EXECUTABLE && name === "chromium" ? { executablePath: process.env.PW_EXECUTABLE } : {}); // PW_EXECUTABLE: a browser already on this machine
  // WT_DEVICE="iPhone 13" plays as that phone (its screen size, pixel density, touch and user agent) instead of the plain 390x844 window
  const dev = process.env.WT_DEVICE ? pw.devices[process.env.WT_DEVICE] : null; if (process.env.WT_DEVICE && !dev) throw new Error(`no device called ${process.env.WT_DEVICE}`);
  const { defaultBrowserType: _bt, ...devOpts } = dev || {}; // eslint-disable-line no-unused-vars -- the engine is chosen on the command line
  const page = await browser.newPage(dev ? devOpts : { viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => { try { if (!localStorage.getItem("lastbanner.pday")) localStorage.setItem("lastbanner.pday", "5"); } catch { /* storage unavailable */ } }); // the practice day follows the real weekday: pin it so the walkthrough plays the same game every day
  const errors = [], results = [];
  page.on("pageerror", e => errors.push(String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")));
  page.on("response", res => { if (res.status() >= 400 && res.url().startsWith(base)) errors.push(res.status() + " " + res.url()); });

  const js = (fn, arg) => page.evaluate(fn, arg);
  const sheetOpen = () => js(() => !document.getElementById("sheet").hidden);
  const tap = async sel => { const el = page.locator(sel).first(); await el.waitFor({ state: "visible", timeout: 5000 }); await el.click(); await page.waitForTimeout(120); };
  const checkWaxButtons = async selector => {
    const result = await page.locator(selector).evaluateAll(buttons => buttons.length && buttons.every(button =>
      getComputedStyle(button).borderImageSource.includes("btn_wax") && button.scrollWidth <= button.clientWidth + 1));
    if (!result) throw new Error("missing wax artwork or clipped button in " + selector);
  };
  const checkDecision = async (back, action, root = "#sheet") => {
    const selector = root + ' .decision-footer:has(> [data-act="' + action + '"])';
    await checkWaxButtons(selector + " > .btn");
    const valid = await page.locator(selector).evaluate((footer, [back, action]) => {
      const [a, b] = footer.children;
      if (footer.children.length !== 2 || a.dataset.act !== back || b.dataset.act !== action) return false;
      // Use layout pixels so the sheet's slide-in animation cannot affect the measurements.
      const stacked = b.offsetTop > a.offsetTop + a.offsetHeight;
      const gap = stacked ? b.offsetTop - a.offsetTop - a.offsetHeight : b.offsetLeft - a.offsetLeft - a.offsetWidth;
      return Math.abs(gap - 12) <= 1 && Math.min(a.offsetHeight, b.offsetHeight) >= 48 &&
        footer.scrollWidth <= footer.clientWidth + 1 && (stacked
          ? Math.min(a.offsetWidth, b.offsetWidth) >= footer.clientWidth - 1
          : b.offsetWidth > a.offsetWidth);
    }, [back, action]);
    if (!valid) throw new Error("incorrect button order, size or spacing for " + action);
  };
  const closeAll = async () => { for (let i = 0; i < 10 && await sheetOpen(); i++) { const x = page.locator('#sheet [data-act="close"]:visible').first(); if (await x.count()) await x.click(); else await js(() => { sheet = null; render(); }); await page.waitForTimeout(120); } };
  const tapTile = async (r, q) => { // centre the camera on a tile, then tap it like a finger would
    const pt = await js(([r, q]) => { camTarget = null; cam.z = 1.3; cam.x = (q + .5) * ts - innerWidth / 2 / cam.z; cam.y = (r + .5) * ts - 260 / cam.z; clampCam(); render(); const rc = document.getElementById("map").getBoundingClientRect(); return [rc.left + ((q + .5) * ts - cam.x) * cam.z, rc.top + ((r + .5) * ts - cam.y) * cam.z]; }, [r, q]);
    await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(150); };
  const freeTiles = () => js(() => [...zoneSet].filter(k => !S.place[k] && !groundTrapAt(k) && !wallRefAt(...k.split(",").map(Number))).map(k => k.split(",").map(Number)));
  const step = async (title, fn) => { const before = errors.length; try { await fn(); if (errors.length > before) throw new Error("page error: " + errors.slice(before).join(" ; ")); results.push(["ok", title]); } catch (e) { results.push(["FAIL", title + ": " + (e && e.message || e).split("\n")[0]]); } };

  const checkMainMenu = async origin => {
    const labels = await page.locator("#sheet .pop-list .btn.wax").allTextContents();
    if (labels.slice(1).join("|") !== "Your wars|Settings|Patch notes|Help & feedback" || await page.locator('#sheet [data-act="testmenu"]').count()) throw new Error("unexpected " + origin + " menu: " + labels);
    await checkWaxButtons('#sheet .pop-list [data-v="patch"]');
    await tap('#sheet .pop-list [data-v="patch"]');
    if (!(await js(() => sheet.type === "patch"))) throw new Error("Patch notes did not open");
    await tap('#sheet [data-act="menuback"]');
    if (!(await js(type => sheet.type === type && (type !== "title" || sheet.tab === "menu"), origin))) throw new Error("Patch notes lost the " + origin + " menu");
  };
  await step("the title menu opens Patch notes directly and Back returns to the menu", async () => { await page.goto(base); await page.waitForFunction(() => typeof runBattle === "function" && !document.getElementById("sheet").hidden, null, { timeout: 30000 });
    await tap('[data-act="titlemenu"]');
    await checkMainMenu("title");
    await tap('#sheet [data-v="support"]');
    if (await page.locator('#sheet [data-v="patch"]').count()) throw new Error("duplicate Patch notes in Help");
    await page.keyboard.press("Escape");
    if (!(await js(() => sheet.type === "title" && sheet.tab === "menu"))) throw new Error("Escape did not restore the title menu"); });
  await step("Patch notes keep the newest updates above older pinned announcements", async () => {
    const saved = await js(() => {
      const previous = DS.announcements, at = (day, hour = 12) => new Date(2026, 11, day, hour).getTime();
      const afterLatest = Date.parse(PATCHES[0].date + "T12:00:00") + 86400000;
      DS.announcements = [
        { title: "Newer notice", active: true, createdAt: afterLatest },
        { title: "Morning notice", active: true, createdAt: at(19, 9) },
        { title: "Scheduled notice", active: true, createdAt: at(17), publishedAt: at(19) },
        { title: "Pinned notice", active: true, pinned: true, createdAt: at(16) },
        { title: "Inactive notice", active: false, createdAt: at(21) },
        { title: "Popup only", active: true, inPatchNotes: false, createdAt: at(21) },
      ];
      return previous;
    });
    try {
      await tap('#sheet .pop-list [data-v="patch"]');
      const headings = await page.locator("#sheet .body > h3").allTextContents();
      const position = label => headings.findIndex(h => h.includes(label));
      // Grouped releases may absorb follow-up patches. Check all current headings on either side of the dated notices.
      const patches = await js(() => PATCHES.filter(p => p.date >= "2026-12-18").map(p => [p.date, p.v]));
      const order = ["Newer notice", ...patches.filter(([d]) => d >= "2026-12-19").map(([, v]) => v),
        "Scheduled notice", "Morning notice", ...patches.filter(([d]) => d === "2026-12-18").map(([, v]) => v), "Pinned notice"].map(position);
      if (order[0] !== 0 || order.some((index, i) => i > 0 && index <= order[i - 1])) throw new Error("unexpected patch positions: " + order);
      if (!headings[position("Pinned notice")].includes("📌")) throw new Error("highlighted notice lost its pin");
      if (!headings[position("Scheduled notice")].includes("19 Dec")) throw new Error("scheduled notice shows its draft date");
      if (position("Inactive notice") !== -1 || position("Popup only") !== -1) throw new Error("hidden announcement in Patch notes");
      await tap('#sheet [data-act="menuback"]');
    } finally { await js(previous => { DS.announcements = previous; }, saved); }
  });
  await step("a practice game starts", async () => { await js(() => { try { localStorage.clear(); } catch { /* storage may be blocked: start from whatever is there */ } }); await page.goto(base); await page.waitForFunction(() => typeof runBattle === "function", null, { timeout: 30000 }); await page.waitForTimeout(800);
    if (await page.locator('[data-act="titlemenu"]').count()) await tap('[data-act="titlemenu"]');
    await tap('#sheet [data-v="support"]');
    await tap('[data-act="testmenu"]'); await tap('[data-act="testgo"]'); await page.waitForTimeout(800); await closeAll();
    if (!(await js(() => mode === "plan" && !!S && typeof DAY === "number"))) throw new Error("not on the planning screen"); });
  await js(() => { S.gold = 9999; render(); }); // enough gold to try everything
  await step("the map shares the title menu and personal settings keep the correct Back route", async () => { await closeAll();
    await tap('#chips [data-act="open"][data-v="menu"]');
    await checkMainMenu("menu");
    await tap('#sheet [data-v="settings"]');
    if (!(await js(() => sheet.type === "settings" && !document.querySelector('#paper [data-v="wars"]')))) throw new Error("wrong settings");
    await checkWaxButtons("#sheet .way-settings .btn");
    await tap('#sheet [data-act="audiomute"]');
    await js(() => { const volume = document.getElementById("mvol"); volume.value = "45"; volume.dispatchEvent(new Event("input", { bubbles: true })); });
    if (!(await js(() => !MUSIC.get().muted && document.querySelector('#sheet [data-act="audiomute"]').textContent === "Mute all"))) throw new Error("mute toggle out of sync");
    await page.goBack();
    await page.waitForFunction(() => sheet?.type === "menu", null, { timeout: 3000 });
    await tap('#sheet [data-v="support"]');
    if (!(await page.locator('#sheet [data-act="wizard"]').count())) throw new Error("tutorial missing from Help");
    await closeAll(); });
  await step("Help opens Ideas, Feedback and Fixes boards with voting and admin actions", async () => { await closeAll();
    await tap('#chips [data-act="open"][data-v="menu"]');
    await tap('#sheet [data-v="support"]');
    if (!(await page.locator('#sheet [data-act="open"][data-v="feedback"]').count())) throw new Error("Feedback button missing from Menu");
    await js(() => {
      window.__fbBackup = { available: DS.available, user: DS.user, feedback: DS.feedback, watch: DS.watchFeedback, add: DS.addFeedback, vote: DS.voteFeedback, upd: DS.updateFeedback, del: DS.deleteFeedback };
      DS.available = true;
      DS.user = { uid: "u1", email: "player@example.com", displayName: "Player" };
      DS.feedback = { loaded: true, loading: false, error: null, unsub: () => {}, items: [
        { id: "i1", kind: "idea", title: "Castle skins", body: "Cosmetic towers", status: "open", adminNote: "", authorUid: "u2", authorName: "Mira", createdAt: 1000, votes: { u2: true } },
        { id: "i2", kind: "idea", title: "Night mode", body: "", status: "open", adminNote: "", authorUid: "u3", authorName: "Sable", createdAt: 2000, votes: { u2: true, u3: true } },
        { id: "f1", kind: "feedback", title: "Pacing feels great", body: "", status: "open", adminNote: "", authorUid: "u3", authorName: "Sable", createdAt: 1800, votes: { u3: true } },
        { id: "b1", kind: "bug", title: "Wall overlap", body: "Corner tile", status: "open", adminNote: "", authorUid: "u2", authorName: "Mira", createdAt: 1500, votes: { u2: true } },
      ] };
      DS.watchFeedback = () => {};
      DS.voteFeedback = id => { const it = DS.feedback.items.find(x => x.id === id); if (!it) return; if (it.votes[DS.user.uid]) delete it.votes[DS.user.uid]; else it.votes[DS.user.uid] = true; render(); };
      DS.addFeedback = async (kind, title, body) => { DS.feedback.items.push({ id: "n" + Date.now(), kind, title: title.trim(), body: body.trim(), status: "open", adminNote: "", authorUid: DS.user.uid, authorName: "Player", createdAt: 3000, votes: { [DS.user.uid]: true } }); render(); return true; };
      DS.updateFeedback = async (id, patch) => { const it = DS.feedback.items.find(x => x.id === id); if (it) Object.assign(it, patch); render(); return true; };
      DS.deleteFeedback = async id => { DS.feedback.items = DS.feedback.items.filter(x => x.id !== id); render(); return true; };
    });
    await tap('#sheet [data-act="open"][data-v="feedback"]');
    const first = await page.locator("#sheet .fb-title").first().innerText();
    if (first !== "Night mode") throw new Error(`expected top idea "Night mode", got "${first}"`);
    if (!(await page.locator('#sheet [data-act="fbshare"]').count())) throw new Error("Share board link button missing");
    if (!(await js(() => fbShareURL("feedback").endsWith("/?board=feedback") && fbShareURL("bug").endsWith("/?board=fixes")))) throw new Error("unexpected shareable board URLs");
    if (await page.locator('#sheet [data-act="fbmanage"]').count()) throw new Error("non-admin saw Manage button");
    await tap('#sheet [data-act="fbvote"][data-v="i1"]');
    await tap('#sheet [data-act="fbvote"][data-v="i2"]'); // vote i1 to 2, i2 to 3 -> still i2 on top; unvote i2 not yet, let's check vote count
    const i1Votes = await page.locator('#sheet [data-act="fbvote"][data-v="i1"] b').innerText();
    if (i1Votes !== "2") throw new Error(`expected 2 votes on i1, got ${i1Votes}`);
    await tap('#sheet [data-act="ctab"][data-v="feedback"]');
    await tap('#sheet [data-act="fbcompose"]');
    await checkDecision("fbcompose", "fbsubmit");
    await tap('#sheet [data-act="fbcompose"]');
    const fbTitle = await page.locator("#sheet .fb-title").first().innerText();
    if (fbTitle !== "Pacing feels great") throw new Error(`expected feedback "Pacing feels great", got "${fbTitle}"`);
    await tap('#sheet [data-act="ctab"][data-v="fixes"]');
    const bugTitle = await page.locator("#sheet .fb-title").first().innerText();
    if (bugTitle !== "Wall overlap") throw new Error(`expected bug "Wall overlap", got "${bugTitle}"`);
    await js(() => { DS.user = { uid: "adm", email: "joshuadeacon1993@gmail.com", emailVerified: true, displayName: "Josh" }; render(); });
    if (!(await page.locator('#sheet [data-act="fbmanage"][data-v="b1"]').count())) throw new Error("admin did not see Manage button");
    await tap('#sheet [data-act="fbmanage"][data-v="b1"]');
    await tap('#sheet [data-act="fbstatus"][data-v="b1"][data-k="done"]');
    if (!(await page.locator("#sheet .fb-st.st-done").count())) throw new Error("admin status change did not mark bug Fixed");
    await js(() => { const b = window.__fbBackup; if (b) { DS.available = b.available; DS.user = b.user; DS.feedback = b.feedback; DS.watchFeedback = b.watch; DS.addFeedback = b.add; DS.voteFeedback = b.vote; DS.updateFeedback = b.upd; DS.deleteFeedback = b.del; delete window.__fbBackup; } });
    await closeAll(); });
  await step("Admin inspects the selected group and submits only the reviewed announcement schedule", async () => {
    await closeAll();
    await js(() => {
      const { user, isAdmin, adminCall, watchAnnouncements } = DS;
      window.__adminFixture = { restore: { user, isAdmin, adminCall, watchAnnouncements }, writes: [] };
      DS.user = { uid: "local-staff" };
      DS.isAdmin = () => true;
      DS.watchAnnouncements = () => {};
      const war = { id: "groupB", hostName: "Rowan", hostUid: "hostB", war: 3, status: "Day 3 of 7", day: 3, humans: 4, bots: 2, maxPlayers: 6, battlesCount: 2 };
      const notice = { id: "noticeA", title: "Castle upgrades", body: "New towers arrive next week.", status: "draft", version: 1, showPopup: true, inPatchNotes: true };
      DS.adminCall = async (operation, payload) => {
        const pageInfo = { page: 0, pages: 1, fetchedAt: Date.now() };
        if (operation === "wars") return { ...pageInfo, wars: [war], total: 1 };
        if (operation === "detail" && payload.gameId === war.id) return { ...pageInfo, war, players: [], battles: [] };
        if (operation === "notifs") return { ...pageInfo, filter: notice.status, counts: { [notice.status]: 1 }, announcements: [{ ...notice }] };
        window.__adminFixture.writes.push({ operation, payload });
        if (operation !== "save" || payload.mode !== "schedule") throw new Error("Unexpected admin operation");
        Object.assign(notice, payload, { status: "scheduled", pendingPush: payload.sendPush });
        return { status: notice.status };
      };
    });
    try {
      const act = (action, value) => tap('#sheet [data-act="' + action + '"]' + (value ? '[data-v="' + value + '"]' : ""));
      const field = name => page.locator('#sheet [data-adm-input="' + name + '"]');
      await tap('#chips [data-act="open"][data-v="menu"]');
      await act("open", "admin");
      await checkWaxButtons("#sheet .way-link");
      await act("admtab", "wars");
      await act("admwar", "groupB");
      await act("admpanel", "actions");
      await act("admdel", "groupB");
      await checkDecision("admback", "admconfirmwar", "#sheet.pop");
      const confirm = await page.locator("#sheet").innerText();
      if (!confirm.includes("Rowan") || !confirm.includes("War 3") || !confirm.includes("groupB") || !confirm.includes("every war")) throw new Error("group confirmation does not identify the target and full scope");
      await act("admback"); // cancel, then return through the list to Admin
      await act("admback");
      await act("admback");
      await act("admtab", "notifs");
      const filters = await page.locator('#sheet [data-act="admfilter"]').allTextContents();
      if (filters.some(label => /\d/.test(label)) || !await page.locator("#sheet #adm-count-draft").count()) throw new Error("announcement counts must sit beside filters");
      if (await page.locator('#sheet [data-act="admfilter"][aria-pressed="true"][data-v="draft"]').count() !== 1) throw new Error("selected draft filter is missing");
      if (await page.locator('#sheet [data-k="push"], #sheet [data-act="admsaveann"]').count()) throw new Error("a draft offered immediate delivery");
      await act("admeditann", "noticeA");
      await field("title").fill("Towers arrive Friday");
      await act("admstep");
      await page.locator('#sheet [data-adm-sel="timing"]').selectOption("schedule");
      const [first, revised] = await js(() => [2, 3].map(days => toLocalInput(Date.now() + days * 86400000)));
      await field("publishAt").fill(first);
      await tap('#sheet [data-adm-check="sendPush"]');
      await field("pushBody").fill("See the new towers");
      await act("admstep");
      await checkWaxButtons("#sheet .adm-site .btn");
      await checkDecision("admback", "admsaveann");
      const review = await page.locator("#sheet").innerText();
      if (!review.includes("Towers arrive Friday") || !review.includes("See the new towers") || !review.includes("all registered devices") ||
        (await page.locator('#sheet [data-act="admsaveann"]').textContent()) !== "Schedule") throw new Error("review does not match the scheduled push");
      await act("admback");
      if ((await field("publishAt").inputValue()) !== first || (await field("pushBody").inputValue()) !== "See the new towers") throw new Error("Back lost draft delivery choices");
      await field("publishAt").fill("");
      await act("admstep");
      if (!(await field("publishAt").isVisible()) || await js(() => window.__adminFixture.writes.length)) throw new Error("invalid schedule advanced or sent a request");
      await field("publishAt").fill(revised);
      await act("admstep");
      await act("admsaveann");
      const valid = await js(value => {
        const [save] = window.__adminFixture.writes;
        return window.__adminFixture.writes.length === 1 && save.operation === "save" && save.payload.mode === "schedule" &&
          save.payload.publishAt === new Date(value).getTime() && save.payload.sendPush && save.payload.pushBody === "See the new towers";
      }, revised);
      if (!valid || !(await page.locator('#sheet [data-k="cancel"]').count()) || await page.locator('#sheet [data-k="push"]').count()) throw new Error("scheduled queue or recorded save was incorrect");
    } finally {
      await js(() => { Object.assign(DS, window.__adminFixture.restore); delete window.__adminFixture; sheet = null; render(); });
    }
  });
  await step("every top-row chip opens and closes", async () => { for (const sel of ['#chips [data-v="day"]', '#chips [data-v="gold"]', '#chips [data-v="recruit"]', '#chips [data-v="board"]']) { await tap(sel); await closeAll(); } });
  for (const [label, sel] of [["Base", '#cmdbar [data-v="keep"]'], ["Army", '#cmdbar [data-v="recruit"]'], ["Hero", '#cmdbar [data-act="openhero"]'], ["Orders", '#cmdbar [data-act="openorders"]'], ["Allies", '#cmdbar [data-act="openorders"][data-v="alli"]']]) {
    await step(`${label}: every tab opens`, async () => { await closeAll(); await tap(sel); if (!(await sheetOpen())) throw new Error("no screen opened");
      const tabs = await page.locator("#sheet .tabs button:visible").count(); for (let i = 0; i < tabs; i++) { await page.locator("#sheet .tabs button:visible").nth(i).click(); await page.waitForTimeout(120); }
      if (!(await js(() => document.querySelector("#sheet").innerText.trim().length > 20))) throw new Error("screen is empty"); await closeAll(); });
  }
  await step("Army upgrades scroll together and the last unit stays selectable", async () => {
    await tap('#cmdbar [data-v="recruit"]');
    await tap('#sheet .tabs [data-v="garrison"]');
    const cards = page.locator('#sheet .trainl [data-act="upk"]');
    if (await cards.count() !== await js(() => UNIT_UP_KEYS.length)) throw new Error("missing upgrades");
    await cards.last().click();
    await js(() => {
      const grid = document.querySelector("#sheet .trainl"), details = document.querySelector("#sheet .trainfoot");
      if (grid.scrollHeight > grid.clientHeight + 1 || grid.getBoundingClientRect().bottom > details.getBoundingClientRect().top + 1)
        throw new Error("upgrade details cover the unit grid");
      if (!grid.lastElementChild.classList.contains("on")) throw new Error("last unit did not select");
    });
    await closeAll();
  });
  await step("rival names use the available space and long order labels fit", async () => {
    await js(() => {
      const rival = RIVALS[0], name = rival.name, pick = psel;
      try {
        rival.name = "Sir Rowan of the Northern Pass (Rowan)";
        psel = { t: "rival", id: rival.id }; renderPlanDock();
        const title = document.querySelector("#pdock .pd-nm b"), act = document.querySelector("#pdock .pd-act");
        if (title.scrollWidth > title.clientWidth + 1 || act.clientWidth > act.firstElementChild.offsetWidth + 1)
          throw new Error("Details reserves space for missing actions or the name is clipped");
        // Exercise the longer live-game label in practice mode.
        const seal = document.querySelector('.sealbar[data-v="seal"]');
        seal.querySelector("b").textContent = "SEAL NEW ORDERS";
        seal.querySelector("small").textContent = "previous orders still stand";
        if (seal.scrollWidth > seal.clientWidth + 1) throw new Error("new orders label overflows");
      } finally { rival.name = name; psel = pick; renderPlanDock(); renderCommands(); }
    });
  });
  await step("all five Armoury cards contain their icons, upgrade dots and labels", async () => {
    await closeAll();
    await tap('#cmdbar [data-v="keep"]');
    await tap('#sheet [data-act="ctab"][data-v="armoury"]');
    const cards = page.locator('#sheet [data-act="gsel"]');
    if (await cards.count() !== 5) throw new Error("expected five Armoury cards");
    await cards.evaluateAll(async tiles => {
      await Promise.all(tiles.map(tile => tile.querySelector("img").decode()));
      for (const tile of tiles) {
        const box = tile.getBoundingClientRect();
        for (const part of ["img", ".pips", "small"]) {
          const r = tile.querySelector(part).getBoundingClientRect();
          if (!r.width || !r.height || r.top < box.top || r.bottom > box.bottom || r.left < box.left || r.right > box.right)
            throw new Error(tile.dataset.v + " has a missing or overflowing " + part);
        }
      }
    });
    await closeAll();
  });
  await step("the Captain’s planning panel shows item attack once", async () => {
    await js(() => {
      const unit = S.owned.find(u => placedAt(u.id) && !UNITS[u.type].engine && u.type !== "healer");
      const { captain, captainItem } = S, pick = psel;
      try {
        S.captain = unit.id;
        psel = { t: "unit", id: unit.id };
        const base = String(unitStats(unit).atk);
        for (const item of ["whetstone", "gauntlets", "daedalus"]) {
          const bonus = "+" + scaledItemAttack(ITEM_ATK[item], itemScale() * .5);
          S.captainItem = item;
          renderPlanDock();
          const stats = document.querySelector("#pdock .pd-stats");
          if (stats.querySelector(".batk")?.textContent !== base || stats.querySelector(".iatk")?.textContent !== bonus)
            throw new Error(`expected ${base} ${bonus} with ${item}, saw ${stats.textContent}`);
        }
      } finally { Object.assign(S, { captain, captainItem }); psel = pick; renderPlanDock(); }
    });
  });
  await step("the shop explains attack bonuses, lifesteal and which crit item wins", async () => {
    await closeAll();
    await tap("#shopbtn");
    for (const [item, rule, tier] of [
      ["whetstone", /\+5 attack/, 1], ["gauntlets", /\+9 attack/, 1],
      ["fang", /13\.8%.*health.*spells and poison/i, 2], ["crystalys", /Daedalus overrides Crystalys/i, 2],
      ["daedalus", /\+30 attack.*25%.*2\.2×.*overrides Crystalys/i, 4],
    ]) {
      await tap(`#sheet [data-act="itier"][data-v="${tier}"]`);
      const card = `#sheet .shopg [data-act="ish"][data-v="${item}"]`;
      await tap(card);
      if (!rule.test(await page.locator("#sheet .udet p").innerText())) throw new Error(`missing interaction for ${item}`);
    }
    await closeAll();
  });
  await step("buy and place a trap", async () => { await tap('#cmdbar [data-v="keep"]'); await tap('#sheet .tabs button:has-text("Defences")'); await tap('#sheet [data-act="dsel"][data-v="spike"]'); await tap('#sheet [data-act="trap"][data-v="spike"]');
    const [r, q] = (await freeTiles())[0]; await tapTile(r, q); if (!(await js(() => S.traps.some(t => t.type === "spike" && placedAt(t.id))))) throw new Error("the trap is not on the map"); await closeAll(); });
  await step("a soldier can stand on a trap and the trap can move under the hero independently", async () => {
    const before = await js(() => JSON.stringify(S));
    try {
      const { unit, soldier, trap, id, hero, gold } = await js(() => {
        const soldier = S.owned.find(u => placedAt(u.id)).id, spike = S.traps.find(t => t.type === "spike");
        return { unit: placedAt(soldier), soldier, trap: spike.tile, id: spike.id, hero: placedAt("champ"), gold: S.gold };
      });
      const pick = key => tapTile(...key.split(",").map(Number));
      const strip = act => tap('#pdock [data-act="' + act + '"]');
      if (await js(key => wallFree(...key.split(",").map(Number), "h"), trap)) throw new Error("wall can be built on a trap");
      await pick(unit);
      await strip("move");
      await pick(trap);
      await js(key => {
        const at = mySnapshot().pieces.filter(p => p.r + "," + p.c === key);
        if (at.length !== 2 || !at.some(p => p.kind === "unit") || !at.some(p => p.type === "spike")) throw new Error("shared tile lost a piece in orders");
      }, trap);
      await pick(trap);
      await strip("pswitch");
      await tap(`#pdock [data-act="move"][data-v="${id}"]`);
      await pick(hero);
      await js(({ trap, soldier, hero, id, gold }) => {
        if (S.place[trap] !== soldier || groundTrapAt(trap) || S.place[hero] !== "champ" || groundTrapAt(hero)?.id !== id || S.gold !== gold)
          throw new Error("moving the trap changed a unit, the trap's identity or gold");
      }, { trap, soldier, hero, id, gold });
      await pick(hero);
      await strip("pswitch");
      await strip("psell");
      await strip("tsell");
      if (!(await js(key => S.place[key] === "champ" && !groundTrapAt(key), hero))) throw new Error("selling the trap disturbed the hero");
    } finally {
      await js(state => { S = JSON.parse(state); psel = sel = sheet = PSELL = null; render(); }, before);
    }
  });
  await step("the Defences tab shows traps, towers and walls out of their limits", async () => { await closeAll(); await tap('#cmdbar [data-v="keep"]'); await tap('#sheet .tabs button:has-text("Defences")');
    const want = await js(() => [`${trapCount(false)}/${TRAP_CAP}`, `${trapCount(true)}/${TOWER_CAP}`, `${S.walls.length}/${wallLimit(ctNow())}`]);
    const got = await page.locator("#sheet .dcaps .dcap b").allInnerTexts(); if (got.join() !== want.join()) throw new Error(`limits show ${got.join(" ")}, expected ${want.join(" ")}`); await closeAll(); });
  await step("the Deploy tab unlocks waves free with castle tiers and owns wave timing", async () => {
    await closeAll();
    const before = await js(() => {
      const state = JSON.stringify(S);
      const owned = Array.from({ length: FIELD_MAX }, (_, i) => ({ id: "field" + i, type: "footman", hp: 1 }));
      S = { ...S, gold: 1000, castle: 1, locked: false, owned, place: defaultPlace(owned.map(u => u.id)), uorders: {}, garrison: [], wavesOpen: 1 };
      ensureGarrison(); sheet = { type: "castle", grp: "army", tab: "deployment" }; render(false);
      return state;
    });
    try {
      if (!/0\/3.*free Footman/.test(await page.locator("#sheet .dp-wave-meta").first().innerText())) throw new Error("empty wave lost its free Footman");
      if (!(await page.locator("#sheet .dp-locked").first().innerText()).includes("Fortress")) throw new Error("locked wave should reference Fortress");
      await js(() => { S.castle = 3; ensureGarrison(); render(false); });
      if (await js(() => wavesOpen() !== 3)) throw new Error("Citadel should unlock all 3 waves free");
      const slots = await page.locator("#sheet .dp-wave-headbar > b").allTextContents();
      if (slots.join("|") !== "Wave 1|Wave 2|Wave 3") throw new Error("wave controls include live details");
      const metas = await page.locator("#sheet .dp-wave-meta").allInnerTexts();
      if (!metas[0].includes("1:30") || !metas[1].includes("3:00") || !metas[2].includes("4:30")) throw new Error("wrong fallbacks " + metas);
      const timing = page.locator('#sheet [data-act="wtime"][data-k="1"]');
      if (await page.locator('#sheet [data-act="wtime"]').count() !== 3) throw new Error("unlocked waves should all be open");
      await timing.focus(); await timing.blur();
      if (await js(() => S.garrison[1].when !== "hero_dies")) throw new Error("abandoned timer changed a wave");
      await timing.selectOption("120");
      await tap('#sheet [data-act="wrush"][data-k="1"]');
      if (await js(() => garrisonPlan()[1].rush || !garrisonPlan()[0].rush || S.garrison[1].when !== "timer" || S.garrison[1].at !== 120)) throw new Error("wave settings did not reach the plan");
      await tap('#sheet [data-act="wrush"][data-k="1"]');
      await tap('#sheet [data-act="wdefault"][data-k="1"]');
      if (await js(() => !garrisonPlan()[1].rush || S.garrison[1].when !== "hero_dies")) throw new Error("wave defaults not restored");
      await js(() => {
        S.owned.push({ id: "a", type: "bowman" }, { id: "b", type: "knight" });
        S.garrison[0].slots[0] = "a"; S.garrison[1].slots[0] = "b"; render();
      });
      await page.locator('#sheet [data-drag="b"]').press("Enter");
      await tap('#sheet [data-drag="a"]');
      await checkDecision("wcancel", "wswap");
      const ask = await page.locator("#sheet .dp-choice").innerText();
      if (!ask.includes("Knight") || !ask.includes("Bowman")) throw new Error("unnamed swap");
      await tap('#sheet [data-act="wswap"]');
      if (await js(() => fieldCount() !== 6 || soldierLocation("a") !== "w:1:0" || soldierLocation("b") !== "w:0:0" || formationIssue())) throw new Error("occupied wave swap changed field supply");
      await js(() => {
        S.owned.push({ id: "c", type: "footman" });
        S.garrison[0].slots[1] = "c"; render();
      });
      await page.locator('#sheet [data-drag="b"]').dragTo(page.locator('#sheet [data-drag="c"]'));
      await tap('#sheet [data-act="wswap"]');
      if (await js(() => soldierLocation("b") !== "w:0:1" || soldierLocation("c") !== "w:0:0" || formationIssue())) throw new Error("drag failed to exchange wave positions");
      await tap('#sheet [data-drag="field0"]');
      await tap('#sheet [data-act="wcap"]');
      await js(() => {
        if (captainId() !== "field0") throw new Error("the selected soldier was not promoted");
        const guardTile = [...zoneSet].find(k => !S.place[k] && myZone(...k.split(",").map(Number)) === "guard");
        if (!guardTile || moveSoldier("field0", "f:" + guardTile)) throw new Error("no legal guard tile");
        render();
      });
      await tap('#sheet [data-drag="field0"]');
      await tap('#sheet [data-act="wfront"]');
      if (await js(() => !sheet.front || S.place[sheet.front] || myZone(...sheet.front.split(",").map(Number)) !== "front")) throw new Error("preview did not find a free Front tile");
      await tap('#sheet [data-act="wfrontgo"]');
      if (await js(() => captainId() !== "field0" || soldierZone("field0") !== "front")) throw new Error("Captain did not move to the Front");
      await tap('#sheet [data-drag="field0"]');
      await tap('#sheet [data-act="wuncap"]');
      if (await js(() => captainId() || soldierRole("field0") !== "Front")) throw new Error("removing Captain changed the soldier's role");
      await js(() => { S.locked = true; render(); });
      if (await page.locator('#sheet [data-drag], #sheet [data-act="wtime"]:enabled, #sheet [data-act="wrush"]:enabled').count()) throw new Error("sealed formation is editable");
    } finally { await js(saved => { S = JSON.parse(saved); sheet = null; render(); }, before); }
  });
  await step("Deploy shows only vacant field slots and distinguishes a swipe from a hold to drag", async () => {
    await js(async () => {
      const original = S, previousSheet = sheet;
      try {
        const owned = Array.from({ length: FIELD_MAX }, (_, i) => ({ id: "field" + i, type: "footman", hp: 1 }));
        S = { ...S, owned, place: defaultPlace(owned.map(u => u.id)), uorders: {}, garrison: [] };
        sheet = { type: "castle", grp: "army", tab: "deployment" };
        renderSheet();
        const soldiers = document.querySelectorAll('#sheet [data-drop="dep"] [data-drag]');
        const slots = () => document.querySelectorAll('#sheet .dp-field [data-act="wdest"]').length;
        if (soldiers.length !== FIELD_MAX || slots()) throw new Error("a full field shows extra Deploy slots");
        const tile = soldiers[0];
        if (getComputedStyle(tile).touchAction === "none") throw new Error("soldiers block native scrolling");
        // WebKit reserves pointer 1 for the real mouse, which can move as the field scrolls.
        const send = (type, y) => tile.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "touch", pointerId: 73, isPrimary: true, clientX: 50, clientY: y }));
        for (const hold of [false, true]) {
          send("pointerdown", 300);
          try {
            if (hold) {
              // A busy phone may defer the hold timer. Wait for its visible cue before moving.
              const limit = performance.now() + 1500;
              while (tile.isConnected && !tile.classList.contains("dp-held") && performance.now() < limit)
                await new Promise(resolve => setTimeout(resolve, 30));
              if (!tile.classList.contains("dp-held")) throw new Error(tile.isConnected ? "no cue on hold" : "the field was redrawn during a hold");
            }
            send("pointermove", 235);
            if (!!document.querySelector(".dp-ghost") !== hold) throw new Error(hold ? "holding did not drag" : "a swipe dragged a unit");
          } finally { send("pointercancel", 235); }
        }
        reserveUnit(owned[0].id);
        renderSheet();
        if (slots() !== 1) throw new Error("a benched soldier should have one place to return to");
      } finally { S = original; sheet = previousSheet; renderSheet(); }
    });
  });
  await step("the install and battle-alert cards show for every alert state", async () => { await closeAll();
    for (const [st, k, want] of [["ask", "alerts", "Turn on alerts"], ["ask", "seal", "results are in"], ["on", "menu", "Turn off on this device"], ["install", "menu", "Add to Home Screen"], ["blocked", "menu", "Try again"], ["ask", "install", "Play it like an app"]]) {
      const txt = await js(([st, k]) => { window.DS = window.DS || {}; const was = DS.pushState; DS.pushState = () => st; sheet = { type: "apptip", k }; render(); const t = document.querySelector("#sheet").innerText; DS.pushState = was; return t; }, [st, k]);
      if (!txt.includes(want)) throw new Error(`${k} card (${st}) is missing "${want}"`); }
    await closeAll(); });
  await step("buy, place and inspect a tower", async () => { await tap('#cmdbar [data-v="keep"]'); await tap('#sheet .tabs button:has-text("Defences")'); await tap('#sheet [data-act="dsel"][data-v="tw1"]'); await tap('#sheet [data-act="trap"][data-v="tower"]');
    const [r, q] = (await freeTiles())[2]; await tapTile(r, q); if (!(await js(() => S.traps.some(t => t.type === "tower" && placedAt(t.id))))) throw new Error("the tower is not on the map");
    await closeAll(); await tapTile(r, q); await page.waitForTimeout(150); if (!(await js(() => /Upgrade/.test(document.getElementById("pdock").innerText)))) throw new Error("the tower's strip has no Upgrade button"); });
  await step("the map strip: hero has Stats, the castle has Upgrade and no second-tap menu, a wall has no Turn", async () => { await closeAll();
    await js(() => { psel = { t: "champ" }; render(); }); if (!(await page.locator('#pdock [data-act="openhero"][data-v="stats"]').count())) throw new Error("no Stats button for the hero");
    await tap('#pdock [data-act="openhero"][data-v="stats"]'); if (!(await js(() => sheet && sheet.tab === "stats"))) throw new Error("Stats did not open the hero's stats"); await closeAll();
    const [cr, cq] = await js(() => CASTLE); await tapTile(cr, cq); await tapTile(cr, cq); if (await sheetOpen()) throw new Error("a second tap on the castle opened a menu");
    if (!(await js(() => /Upgrade|Max tier/.test(document.getElementById("pdock").innerText)))) throw new Error("the castle strip has no Upgrade button");
    if (await js(() => /\d+g/.test((document.querySelector('#pdock [data-act="castleup"]') || {}).innerText || ""))) throw new Error("the castle's Upgrade button still shows its gold cost");
    if (await js(() => /📊/.test(document.getElementById("pdock").innerHTML))) throw new Error("the Stats button still uses the emoji icon");
    if (await js(() => { psel = { t: "wall", id: (S.walls[0] || {}).id }; render(); return S.walls.length && !!document.querySelector('#pdock [data-act="wrot"]'); })) throw new Error("a wall still has a Turn button");
    await js(() => { psel = null; render(); }); });
  await step("same-day unit refund pays 100% and Reset plan reverts planning-phase changes", async () => { await closeAll();
    const before = await js(() => { S.gold = Math.max(S.gold, 500); ensureDaySnap(true); render(); return { gold: S.gold, n: S.owned.length, disabled: document.getElementById("resetplanbtn").disabled }; });
    if (!before.disabled) throw new Error("Reset plan should start disabled with no changes");
    await js(() => { A.buy("footman"); sel = null; render(); });
    const bought = await js(() => { const u = S.owned[S.owned.length - 1]; return { id: u.id, price: unitSellPrice(u), cost: UNITS.footman.cost, disabled: document.getElementById("resetplanbtn").disabled }; });
    if (bought.price !== bought.cost) throw new Error(`same-day unit refund was ${bought.price}, expected ${bought.cost}`);
    if (bought.disabled) throw new Error("Reset plan stayed disabled after buying a unit");
    await js(id => { A.usell(id); render(); }, bought.id);
    if ((await js(() => S.gold)) !== before.gold) throw new Error("full same-day refund did not restore exact gold");
    await js(() => { A.buy("footman"); sel = null; render(); });
    await tap("#resetplanbtn");
    if (!(await js(() => sheet && sheet.type === "resetplan"))) throw new Error("Reset plan confirmation sheet did not open");
    await checkDecision("close", "resetplan", "#sheet.pop");
    const originalViewport = page.viewportSize();
    try {
      await page.setViewportSize({ width: 320, height: 568 });
      await checkDecision("close", "resetplan");
      if (!await js(() => document.querySelector('#sheet [data-act="resetplan"]').offsetWidth === document.querySelector("#sheet .decision-footer").clientWidth)) throw new Error("narrow confirmation did not stack");
    } finally { await page.setViewportSize(originalViewport); }
    await tap('#sheet [data-act="resetplan"]');
    const after = await js(() => ({ gold: S.gold, n: S.owned.length, disabled: document.getElementById("resetplanbtn").disabled }));
    if (after.gold !== before.gold || after.n !== before.n || !after.disabled) throw new Error(`Reset plan failed: ${JSON.stringify(after)} vs ${JSON.stringify(before)}`); });
  await step("the hero and shop show one inactive backpack item until an equipped item is sold", async () => {
    await js(() => {
      const keep = S;
      try {
        S = newPlayerState(); S.ob = 0; S.tree.base = 1;
        const gear = ["boots", "sandals", "fang", "herbs", "net", "hpring"];
        applyBattleInventory(S, rapierInventory(gear, true));
        A.openhero("items"); render();
        const packed = () => document.querySelector('#sheet [data-packed="sandals"]');
        if (!packed() || document.querySelectorAll('#sheet [data-act="hitem"]').length !== 6) throw new Error("wrong hero slots");
        A.shop(); sheet.ish = "sandals"; render();
        if (!packed() || !document.querySelector('#sheet [data-act="isell"][data-v="sandals"]')) throw new Error("stored item missing in shop");
        A.isell("rapier"); render();
        if (packed() || S.items.join() !== gear.join()) throw new Error("backpack did not return on sale");
      } finally { S = keep; sheet = null; render(); }
    });
  });
  await step("Reset plan keeps previously learned skills, items and banner edits", async () => {
    const ok = await js(() => {
      const keep = S;
      try {
        S = newPlayerState(); S.ob = 0; S.gold = 800; S.tree.base = 1; S.items = ["boots"];
        ensureDip(); sanitizePlace(); ensureDaySnap(true);
        S.savedAt = 777; S.banner.tv = "Hold the line";
        if (hasPlanChanges()) return false;
        A.isell("boots"); A.ibuy("jerkin"); S.tree.base = 2;
        A.resetplanask(); A.resetplan();
        return S.gold === 800 && S.items.join() === "boots" && S.tree.base === 1 &&
          S.banner.tv === "Hold the line" && S.savedAt === 777 && !hasPlanChanges();
      } finally { S = keep; sheet = null; render(); }
    });
    if (!ok) throw new Error("Reset plan changed an earlier skill, item or unrelated setting");
  });
  await step("a same-day gift swap can be reset twice without minting gold", async () => {
    const ok = await js(() => {
      const keep = S;
      try {
        S = newPlayerState(); S.ob = 0; S.gold = 3200; S.castle = 3;
        S.items = ["buckler", "whetstone", "herbs", "salve", "gauntlets"];
        ensureDip(); ensureDaySnap(true); spinCheck(); A.spinopen();
        const gift = S.spin.offer[0];
        A.ibuy("rapier"); A.spinpick(gift);
        const quoted = spinSheet().includes("+" + itemRefund("rapier") + "g");
        A.spinrep("rapier"); A.resetplan(); A.resetplan();
        return quoted && S.gold === 3200 && S.items.length === 6 && S.items.includes(gift) && !S.items.includes("rapier");
      } finally { S = keep; sheet = null; render(); }
    });
    if (!ok) throw new Error("the gift, quote or balance was wrong after reset");
  });
  await step("a deferred gift with three duplicates can be claimed once as gold", async () => {
    const ok = await js(() => {
      const keep = S;
      try {
        S = newPlayerState(); S.ob = 0; S.gold = 1400; ensureDip(); ensureDaySnap(true);
        S.spin = { tier: 1, day: 2, offer: ["buckler", "boots", "jerkin"], rolled: true, shown: true };
        A.spinopen(); A.ibuy("buckler"); A.ibuy("boots"); A.spingold();
        if (!S.spin || spinSheet().includes('data-act="spingold"')) return false;
        A.ibuy("jerkin");
        if (!spinSheet().includes('data-act="spingold"')) return false;
        A.spingold(); A.spingold(); A.resetplan();
        return !S.spin && S.gold === 1400 + SPIN_GOLD && !S.items.length;
      } finally { S = keep; sheet = null; render(); }
    });
    if (!ok) throw new Error("the deferred gift blocked the next gift or paid the wrong amount");
  });
  await step("the gift: Roll, Stop, the reels land, pick another and take it", async () => { await closeAll();
    await js(() => { S.spin = { tier: 1, day: 2, bonus: false, offer: rollSpin("walk", 1, S.items), week: null, at: Date.now(), shown: true }; S.items = S.items.slice(0, 2); sheet = { type: "spin" }; render(); });
    if (!(await js(() => /Roll for your gift/.test(document.querySelector("#sheet").innerText)))) throw new Error("the gift does not start on Roll for your gift");
    await tap('#sheet [data-act="spinroll"]'); await tap('#sheet [data-act="spinstop"]'); await page.waitForTimeout(4000);
    const offer = await js(() => S.spin.offer); if (!(await page.locator(`#sheet .reel.pick.on[data-v="${offer[0]}"]`).count())) throw new Error("the first item is not picked with the glow");
    await tap(`#sheet [data-act="spinsel"][data-v="${offer[1]}"]`); if (!(await page.locator(`#sheet [data-act="spinpick"][data-v="${offer[1]}"]`).count())) throw new Error("tapping the second item did not pick it");
    await tap('#sheet [data-act="spinpick"]'); if (!(await js(k => S.items.includes(k) && !S.spin, offer[1]))) throw new Error("the picked item was not taken"); await closeAll(); });
  await step("the mercenary camp: + and − set the amount, and only Place bid bids", async () => { await closeAll();
    await js(() => { sheet = { type: "camp", tab: "mercs" }; render(); }); const k = await js(() => { const R = mercToday(); return R.head; }), lo = await js(k => mercMin(k, true), k);
    await tap('#sheet [data-act="mstep"][data-v="1"]'); if (await js(k => !!(S.bids || {})[k], k)) throw new Error("+ placed a bid on its own");
    const step = await js(() => MERC_BID_STEP);
    await tap('#sheet [data-act="msubmit"]'); if ((await js(k => (S.bids[k] || {}).gold, k)) !== lo + step) throw new Error("Place bid did not bid the shown amount");
    if (!(await js(b => document.querySelector("#sheet .mhead").innerText.includes(String(b)), lo + step))) throw new Error("the group's card does not show your bid"); await js(k => { delete S.bids[k]; }, k); await closeAll(); });
  await step("every mercenary has its own creature sprite in every pose, and the gold coin tag exists", async () => {
    const bad = await js(() => { const out = []; for (const k of Object.keys(MERC_UNITS)) for (const pose of ["", "w0", "w1", "w2", "w3", "a1", "a2"]) { const cv = spr(k, "#3a7bd5", pose); if (!MERC_ART[k] || !cv.width || !cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data.some((v, i) => i % 4 === 3 && v)) out.push(k + " " + pose); } if (!mercCoin().width) out.push("coin"); return out; });
    if (bad.length) throw new Error("mercenary sprites missing: " + bad.join(", ")); });
  await step("invite the third ally, withdraw support and privately ignore an incoming invitation", async () => {
    await closeAll();
    const saved = await js(() => JSON.stringify(S));
    try {
      const [target, partner] = await js(() => {
        const [a, b] = RIVALS.map(r => r.id);
        S.pairs = [[a, b], ["you", a], ["you", b]].map(ids => ids.sort().join("|"));
        S.pactAct = {}; S.livePacts = []; S.liveDip = [];
        sheet = { type: "orders", grp: "alli" }; render(false);
        return [a, b];
      });
      await tap('#sheet [data-act="pbetrayopen"]');
      await tap('#sheet [data-act="pbtgt"][data-v="both"]');
      if (await page.locator('#sheet [data-act="backinvite"]').count()) throw new Error("both targets offered an invitation");
      await tap(`#sheet [data-act="pbtgt"][data-v="${target}"]`);
      await tap(`#sheet [data-act="backinvite"][data-k="${partner}"]`);
      const supported = await js(() => buildPlans()[0].backedBy);
      if (supported !== partner) throw new Error("the invited bot did not back its ally");
      const [sender, victim] = await js(ids => ids.map(id => RIVALS.find(r => r.id === id).name), [partner, target]);
      const accepted = page.locator('#sheet .invcard:has([data-v="withdrawBacking"])');
      if (await accepted.locator("b").innerText() !== `${sender} stays your ally if you betray ${victim}.` || await accepted.locator("p").count())
        throw new Error("expected a one-sentence betrayal agreement");
      if (await page.locator("#sheet .body").evaluate(el => el.scrollWidth > el.clientWidth + 1)) throw new Error("private card overflows");
      await tap('#sheet [data-act="backreply"][data-v="withdrawBacking"]');
      if (await js(() => buildPlans()[0].backedBy || backingInvites().length)) throw new Error("withdrawal left active support");
      await js(([target, inviter]) => {
        S.pactAct = {}; S.locked = true;
        S.liveDip = [{ type: "backing", id: "incoming", inviter, partner: "you", target, status: "open", visibleTo: ["you", inviter] }];
        render(false);
      }, [target, partner]);
      const card = page.locator('#sheet .invcard:has([data-v="ignoreBacking"])');
      if (await card.locator("b").innerText() !== `${sender} plans to betray ${victim}. Want to join?`) throw new Error("wrong betrayal invitation");
      if (!(await card.innerText()).includes(`Ignoring won’t notify ${sender}.`)) throw new Error("missing privacy tip");
      await tap('#sheet [data-v="ignoreBacking"]');
      if (!(await js(() => S.locked && S.liveDip[0].status === "open" && !pendingBacking().length)) || await card.count())
        throw new Error("ignoring must hide the invitation privately and keep orders sealed");
    } finally { await js(state => { S = JSON.parse(state); sheet = null; render(); }, saved); }
  });
  await step("leave a new alliance immediately, then see a lord change sides before battle", async () => {
    await closeAll();
    const saved = await js(() => {
      const state = JSON.stringify(S), id = RIVALS[0].id;
      S.pairs = []; S.livePacts = [{ members: ["you", id], pairs: [[id, "you"].sort().join("|")] }];
      sheet = { type: "orders", grp: "alli" }; render(false);
      return state;
    });
    await tap('#sheet [data-act="pleave"]');
    await tap('#sheet [data-act="pactno"]');
    if (!(await js(() => allyShielded(RIVALS[0].id)))) throw new Error("cancel left the alliance");
    await tap('#sheet [data-act="pleave"]');
    await tap('#sheet [data-act="pleaveyes"]');
    if (!(await js(() => !allyShielded(RIVALS[0].id) && document.querySelectorAll('#sheet [data-act="dippropose"]:enabled').length))) throw new Error("could not invite after leaving");
    const move = await js(state => {
      S = JSON.parse(state); sheet = null; render();
      const names = { a: "Arlo", b: "Bran", c: "Cara", d: "Dara" };
      const plans = Object.keys(names).map((pid, i) => ({ pid, name: names[pid], cls: "mage", color: SEAT_COLORS[i], banner: defaultBanner(), level: 3,
        leftAlliance: pid === "a", pacts: pid === "a" ? ["c"] : pid === "c" ? ["a"] : [] }));
      showIntro(introData(plans, ["a|b"], [], names, false), () => {});
      const text = document.querySelector("#intro .imove")?.textContent;
      document.getElementById("intro").remove(); return text;
    }, saved);
    if (!/Arlo.*Left Bran.*Joined Cara/s.test(move)) throw new Error("missing pre-battle switch");
  });
  await step("the houses-gather screen: lords two to a row in same-size cards, and a hired group marches in and lands as an icon on its lord's hero", async () => {
    await closeAll();
    const r = await js(async () => { const names = { a: "You", b: "Brannoch", c: "Mira", d: "Tolliver", e: "Sable" }, cols = ["#3a7bd5", "#d53a3a", "#3ad56a", "#d5a03a", "#9a4ad5"], cls = ["warrior", "mage", "archer", "rogue", "shaman"];
      const cards = Object.keys(names).map((pid, i) => ({ pid, bloc: null, name: names[pid], color: cols[i], cls: cls[i], level: 3 + i, banner: defaultBanner(), tier: 1 + (i % 3), me: pid === "a" }));
      showIntro({ cards, fresh: [], kept: [], broken: [], mercs: [], bets: [{ pid: "b", other: "d", bmode: "base" }], final: false, fin2: false, names, rapiers: [], auction: [{ id: "troll", winner: "c", gold: 300, bids: [{ pid: "b", gold: 270 }, { pid: "c", gold: 300 }] }] }, () => {});
      await new Promise(res => setTimeout(res, 9500));
      const hs = new Set([...document.querySelectorAll("#intro .icard")].map(c => Math.round(c.getBoundingClientRect().height))), st = document.querySelector('#intro .icard[data-pid="c"] .hw .mbadge'), lefts = new Set([...document.querySelectorAll("#intro .icard")].map(c => Math.round(c.getBoundingClientRect().left)));
      const inlineTags = document.querySelectorAll("#intro .icard .tx .lordtag").length;
      const bTraitors = document.querySelectorAll('#intro .icard[data-pid="b"] .itags .lordtag.traitor').length;
      const out = { sizes: hs.size, cols: lefts.size, stack: !!st && !st.classList.contains("hid"), name: st ? st.title : "", inlineTags, bTraitors };
      document.getElementById("intro").remove(); return out; });
    if (r.sizes !== 1) throw new Error("lord cards are not all the same size"); if (r.cols !== 2) throw new Error("lords are not two to a row"); if (!r.stack || !/Troll/.test(r.name)) throw new Error("the hired group did not land as an icon on the winner's hero"); if (r.inlineTags !== 0) throw new Error("badges are still inside the card name slot"); if (r.bTraitors !== 1) throw new Error(`expected 1 traitor badge on betrayer card, got ${r.bTraitors}`); });
  await step("compare and buy a tower upgrade", async () => { await closeAll(); await js(() => { S.castle = 3; const t = S.traps.find(x => x.type === "tower"); t.tk = "tower2"; render(); });
    await tap('#cmdbar [data-v="keep"]'); await tap('#sheet .tabs button:has-text("Defences")'); await tap('#sheet [data-act="dsel"][data-v="tw1"]');
    if (await page.locator('#sheet [data-act="move"]').count()) throw new Error("the owned tower slot still offers Move");
    if (!(await page.locator("#sheet .cmp").count())) throw new Error("no stats comparison"); await tap('#sheet [data-act="tpick"][data-v="towerS"]');
    if (!(await js(() => /sniper/i.test(document.querySelector("#sheet .cmp").innerText)))) throw new Error("the comparison did not switch to the Sniper Tower");
    await tap('#sheet [data-act="tup"]'); if (!(await js(() => S.traps.some(t => t.tk === "towerS")))) throw new Error("the upgrade was not bought"); await closeAll(); });
  await step("only stone wall ends get towers as you build, and breaches never add towers", async () => {
    await js(() => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 16;
      const c = cv.getContext("2d"); c.scale(16 / ts, 16 / ts);
      const tower = wallSprite(3, "tower"), crown = tower.getContext("2d").getImageData(0, 1, 16, 3).data;
      const silhouette = tower.getContext("2d").getImageData(0, 0, 16, 10).data; // above the ground shadow
      const check = (tier, links, expected, hp = 1, builtLinks = links, dir = "h") => {
        c.clearRect(0, 0, ts, ts);
        drawWallTile(c, 0, 0, tier, hp, "#275799", 0, dir, links, builtLinks);
        const top = c.getImageData(0, 1, 16, 3).data;
        // Compare only the opaque stones. A span can show through the gaps.
        const capped = crown.every((v, i) => crown[i | 3] !== 255 || top[i] === v);
        if (capped !== expected) throw new Error(`wrong cap at tier ${tier}, links ${links}, built ${builtLinks}, HP ${hp}`);
        if (expected && !links) {
          const drawn = c.getImageData(0, 0, 16, 10).data;
          if (silhouette.some((v, i) => i % 4 === 3 && v !== drawn[i])) throw new Error(`lone stone tower has a ${dir} wall stub`);
        }
        if (tier < 3 && (links === WL_E || links === WL_W)) {
          const plain = wallSprite(tier, "h").getContext("2d").getImageData(0, 1, 16, 3).data;
          if (plain.some((v, i) => v !== top[i])) throw new Error("wooden wall ends must stay plain");
        }
      };
      for (const tier of [1, 2, 3]) {
        for (const links of [0, WL_N, WL_S, WL_NE, WL_NW, WL_SE, WL_SW]) check(tier, links, tier === 3);
        check(tier, 0, tier === 3, 1, 0, "v");
        for (const links of [WL_N | WL_S, WL_NE | WL_SW, WL_NW | WL_SE, WL_E | WL_S, WL_W | WL_E | WL_N]) check(tier, links, false);
        const row = [];
        for (let end = 0; end < 5; end++) {
          row.push([0, end]);
          for (const [, col] of row) check(tier, wallLinks(row, 0, col), tier === 3 && (col === 0 || col === end));
        }
      }
      const wallMeta = Array.from({ length: 5 }, (_, x) => ({ x, y: 0, pid: "blue" }));
      for (const health of [[1, .4, 0, 1, 1], [0, 1, 1, 1, 0], [0, 0, 1, 0, 0], [1, 1, 1, 1, 1]]) {
        const walls = replayWalls({ wallMeta }, { w: health }, 0);
        if (walls.length !== health.length) throw new Error("missing wall or rubble");
        for (const { wi, hp, links, builtLinks } of walls) {
          check(3, links, hp > 0 && (wi === 0 || wi === 4), hp, builtLinks);
        }
      }
      cv.width = cv.height = 64;
      c.imageSmoothingEnabled = false;
      c.drawImage(tower, 0, 4, 64, 64);
      if (wallPortrait(3) !== cv.toDataURL()) throw new Error("stone wall portrait should show just the tower");
    });
  });
  await step("diagonal walls join at the corner without crossing an L-shaped wall", async () => {
    await js(() => {
      const elbow = [[0, 0], [0, 1], [1, 1]];
      if (wallLinks(elbow, 0, 0) !== WL_E || wallLinks(elbow, 1, 1) !== WL_N) throw new Error("extra diagonal on corner");
      for (const tier of [1, 2, 3]) for (const path of [[[0, 0], [1, 1]], [[0, 1], [1, 0]]]) {
        const cv = document.createElement("canvas"); cv.width = 32; cv.height = 48;
        const c = cv.getContext("2d");
        c.scale(16 / ts, 16 / ts);
        for (const [r, col] of path) drawWallTile(c, r, col, tier, 1, "#275799", 0, "h", wallLinks(path, r, col));
        if (!c.getImageData(16, 16, 1, 1).data[3]) throw new Error("gap between diagonal walls");
        // Sample inside both intersections, where either drawing order would fill the pixel.
        const east = path[0][1] === 0, span = wallSprite(tier, east ? "se" : "sw"), end = wallSprite(tier, tier === 3 ? "tower" : "post");
        const check = (sprite, x, y, dx, dy) => {
          const expected = sprite.getContext("2d").getImageData(x, y, 1, 1).data;
          const seen = c.getImageData(x + dx, y + dy, 1, 1).data;
          if (expected[3] !== 255 || expected.some((v, i) => v !== seen[i])) throw new Error("wall overlap reversed at tier " + tier);
        };
        check(span, east ? 4 : 11, 11, 8, 0);
        // Measure the solid span at the tile boundary in both directions, excluding the outline.
        const cross = c.getImageData(east ? 16 : 15, 0, 1, 32).data;
        const solid = Array.from({ length: 32 }, (_, row) => row).filter(row => cross[row * 4 + 3] === 255);
        if (tier === 1 && solid.length !== 8) throw new Error("palisade stakes changed thickness");
        if (tier >= 2 && solid.length < 13) throw new Error("thin diagonal wall at tier " + tier);
        if (tier >= 2 && solid[0] + solid.at(-1) !== 32) throw new Error("diagonal is off the centreline of the posts");
        check(end, east ? 5 : 10, 8, east ? 16 : 0, 16);
        if (tier >= 2) {
          // The span covers the face of the upper post but stays under its cap.
          // At the lower post the cap and the face both cover the incoming span.
          const join = east ? 10 : 5, dx = path[0][1] * 16;
          check(span, east ? 2 : 13, 12, 8, 0);
          check(end, join, tier === 3 ? 5 : 4, dx, 0);
          if (tier === 3) {
            // Both shoulders meet directly under the crown on either slope.
            check(span, east ? 11 : 4, 22, east ? -8 : 24, -16);
            check(span, east ? 4 : 11, 6, 8, 0);
          }
          check(end, east ? 5 : 10, 4, east ? 16 : 0, 16);

          // Extend downwards. The corner must meet the full width of the
          // vertical walk and the old end post must disappear.
          const turn = [...path, [2, path[1][1]]], x = path[1][1] * 16;
          c.clearRect(0, 0, 2 * ts, 3 * ts);
          for (const [r, col] of turn) drawWallTile(c, r, col, tier, 1, "#275799", 0, "h", wallLinks(turn, r, col));
          if (c.getImageData(x + 5, 21, 6, 10).data.some((v, i) => i % 4 === 3 && v !== 255))
            throw new Error("gap where the diagonal meets the vertical wall");
          for (const edge of [3, 12]) if (c.getImageData(x + edge, 28, 1, 1).data[3])
            throw new Error("a square post is still sticking out of the turn");
        }
      }
    });
  });
  await step("alliance standards match their gates and only nearer trees cover a wall", async () => {
    await js(() => {
      const silks = allianceSilks(allianceGroups(["a|b", "c|d", "d|e"], ["a", "b", "c", "d", "e"], "b"));
      if (!silks.get("a") || silks.get("a") !== silks.get("b") || silks.get("b") === silks.get("e") || silks.has("solo"))
        throw new Error("alliances need distinct matching colours");
      const markers = [];
      queueRoadBanners(markers, CASTLE, silks.get("a"));
      queueRoadBanners(markers, CASTLE, silks.get("solo"));
      if (markers.length !== 1) throw new Error("one banner per allied gate");
      const state = { res: { pacts0: ["a|b", "a|c", "b|c"], order: ["a", "b", "c"], me: "a",
        hl: [{ kind: "betray", t: 5, pid: "a", other: "b", backedBy: "c" }, { kind: "split", t: 9, pid: "a", others: ["c"] }] } };
      const cloth = replaySilk(state, "b", 4);
      if (!cloth || replaySilk(state, "b", 5) || replaySilk(state, "a", 5) !== cloth || replaySilk(state, "c", 5) !== cloth ||
          replaySilk(state, "a", 9) || replaySilk(state, "b", 4) !== cloth)
        throw new Error("alliance colours must follow a backed betrayal, split and rewind");
      const cv = document.createElement("canvas"); cv.width = cv.height = ts;
      const c = cv.getContext("2d"), x = cam.x, y = cam.y;
      try {
        cam.x = cam.y = 0;
        for (const near of [true, false]) {
          const scene = [], walls = [];
          queueTree(scene, ts / 2, ts * (near ? 1.1 : .7), pineSprite(0));
          queueMapWall(walls, 0, 0, 3, 1, "#275799", 0, "h", WL_NE);
          const pixel = () => c.getImageData(ts / 2, ts / 2, 1, 1).data.join();
          c.clearRect(0, 0, ts, ts);
          paintMapScene(c, walls, []);
          const wall = pixel();
          paintMapScene(c, walls, scene);
          if ((pixel() === wall) === near) throw new Error("tree and wall depth is reversed");
        }
      } finally { cam.x = x; cam.y = y; }
    });
  });
  await step("build two joined walls on the map", async () => { await closeAll(); await tap('#cmdbar [data-v="keep"]'); await tap('#sheet .tabs button:has-text("Defences")'); await tap('#sheet [data-act="dsel"][data-v="wall+"]'); await tap('#sheet [data-act="wbuild"]');
    const free = await freeTiles(), n0 = await js(() => S.walls.length), pair = free.find(([r, q]) => free.some(([a, b]) => a === r && b === q + 1) && free.length);
    const ok = await js(([r, q]) => routeOpen(`${r},${q}`, null) && routeOpen(`${r},${q + 1}`, null), pair); if (!ok) throw new Error("no room for a wall pair");
    await tapTile(pair[0], pair[1]); await tapTile(pair[0], pair[1] + 1); await tap('#hint [data-act="wdone"]');
    await closeAll();
    if ((await js(() => S.walls.length)) - n0 < 2) throw new Error("walls were not built"); });
  await step("placed walls and upgraded towers have no Move controls and reject relocation", async () => {
    const saved = await js(() => JSON.stringify(S));
    try {
      const ids = await js(() => [S.traps.find(t => t.tk === "towerS").id, S.walls.at(-1).id]);
      for (const id of ids) {
        const tile = await js(id => placedAt(id).split(",").map(Number), id);
        await tapTile(...tile);
        if (!(await js(id => psel?.id === id, id)) || await page.locator('#pdock [data-act="move"]').count())
          throw new Error("expected a fixed building in the map strip");
        await tapTile(...tile);
        if (!(await js(id => sheet?.id === id, id)) || await page.locator('#sheet [data-act="move"]').count())
          throw new Error("expected fixed building details without Move");
        await closeAll();
        await js(id => {
          const to = [...zoneSet].find(k => !S.place[k] && !groundTrapAt(k) && routeOpen(k, id));
          if (!to || armyLocked()) throw new Error("need an empty tile and editable orders");
          const layout = () => JSON.stringify([S.gold, S.place, S.castle, S.traps, S.walls]);
          const before = layout();
          A.move(id);
          A.pick(id);
          A.bench(id);
          if (sel || !placeOnMap(id, to) || layout() !== before) throw new Error("relocation was allowed or changed a building, its upgrade or gold");
        }, id);
      }
    } finally {
      await js(state => { S = JSON.parse(state); psel = sel = sheet = PSELL = null; render(); }, saved);
    }
  });
  await step("sell an older wall with no spending gold and reset the connected pair", async () => {
    const saved = await js(() => JSON.stringify(S));
    try {
      const tile = await js(() => {
        const w = S.walls.at(-1);
        w.boughtDay = String(DAY - 1); S.gold = 0; ensureDaySnap(true);
        S.locked = true; A.wsell(w.id);
        if (!findWall(w.id) || S.gold) throw new Error("a sealed sale got through");
        psel = { t: "wall", id: w.id }; render();
        return placedAt(w.id).split(",").map(Number);
      });
      await tap('#pdock [data-act="unseal"]');
      await tap('#cmdbar [data-v="keep"]');
      await tap('#sheet .tabs button:has-text("Defences")');
      await tap('#sheet [data-act="dsel"][data-v="wall+"]');
      await tap('#sheet [data-act="wpick"]');
      await tapTile(...tile);
      await tap('#sheet [data-act="wsell"]');
      await js(() => {
        const start = S.daySnap, id = start.walls.at(-1).id, other = start.walls.at(-2).id;
        if (S.gold !== Math.floor(WALL_COST / 2) || findWall(id) || placedAt(id) || !placedAt(other)) throw new Error("wrong wall or payout");
        A.resetplanask(); A.resetplan();
        if (S.gold !== 0 || !placedAt(id) || !placedAt(other)) throw new Error("reset lost a wall or kept the payout");
        render();
      });
      await tapTile(...tile);
      await tap('#pdock [data-act="psell"]');
      await tap('#pdock [data-act="wsell"]');
      if (await js(() => S.gold !== Math.floor(WALL_COST / 2))) throw new Error("map sale gave the wrong payout");
    } finally {
      await js(state => { S = JSON.parse(state); psel = sel = sheet = PSELL = WALL_BUILD = null; render(); }, saved);
    }
  });
  await step("wall details show and pay the full refund this turn and half on later turns", async () => {
    const saved = await js(() => ({ walls: S.walls, place: S.place, gold: S.gold, cost: WALL_COST }));
    try {
      for (const [label, amount] of [["Refund", saved.cost], ["Sell", Math.floor(saved.cost / 2)]]) {
        const { tile, gold } = await js(older => {
          const wall = S.walls.at(-1);
          if (older) wall.boughtDay = String(DAY - 1);
          return { tile: placedAt(wall.id).split(",").map(Number), gold: S.gold };
        }, label === "Sell");
        await tapTile(...tile);
        await tapTile(...tile);
        const button = '#sheet [data-act="wsell"]';
        if (await page.locator(button).textContent() !== label || await page.locator("#sheet #offer-wsell").textContent() !== `+${amount}g`)
          throw new Error(`wall details should offer ${label} +${amount}g`);
        await tap(button);
        if (await js(() => S.gold) !== gold + amount) throw new Error("wall payout differs from the offer");
      }
    } finally {
      await js(({ walls, place, gold }) => { Object.assign(S, { walls, place, gold }); sheet = psel = null; render(); }, saved);
    }
  });
  await step("set the army plan and fall-back", async () => { await closeAll(); await tap('#cmdbar [data-act="openorders"]'); await tap('#sheet .tabs button:has-text("Strategy")');
    if (await page.locator('#sheet [data-act="aplan"]').count()) { await tap('#sheet [data-act="aplan"][data-v="hunt"]'); await tap('#sheet [data-act="fback"][data-v="castle"]'); if (!(await js(() => S.strategy.plan === "hunt" && S.strategy.fallback === "castle"))) throw new Error("orders did not stick"); } await closeAll(); });
  await step("zones: the Front plan and the temper reach the battle plan, there are no flanks, and waves have no zone choice", async () => { await closeAll(); if (!(await js(() => zoneV1Now()))) return;
    await tap('#cmdbar [data-act="openorders"]'); await tap('#sheet .tabs button:has-text("Strategy")');
    if (!(await page.locator("#sheet .zjobs").count())) throw new Error("the Strategy tab does not show the army's jobs");
    await tap('#sheet [data-act="zfront"][data-v="hunt"]');
    if (!(await js(() => buildPlans()[0].front === "hunt")) || !(await page.locator("#sheet").innerText()).includes("When a hero falls"))
      throw new Error("Hero Hunt must explain when it moves on and reach the battle plan");
    await tap('#sheet [data-act="zfront"][data-v="assault"]');
    const assaultText = await page.locator("#sheet").innerText();
    if (!(await js(() => buildPlans()[0].front === "assault")) || assaultText.includes("When a hero falls") || !assaultText.includes("nearest unit, hero or castle"))
      throw new Error("switching to Assault must explain the nearest target and clear the hunt instructions");
    await tap('#sheet [data-act="zfront"][data-v="siege"]'); await tap('#sheet .tabs button:has-text("Combat")'); await tap('#sheet [data-act="ztemper"][data-v="wary"]');
    const p = await js(() => { const q = buildPlans()[0]; return { front: q.front, temper: q.temper, flanks: q.flanks || null, flankBtns: document.querySelectorAll('#sheet [data-act="zflank"]').length, zones: ZONES }; });
    if (p.front !== "siege" || p.temper !== "wary" || p.flanks || p.flankBtns || p.zones.join() !== "guard,front") throw new Error("zone orders did not reach the plan, or flanks are still there: " + JSON.stringify(p));
    await closeAll(); await tap('#cmdbar [data-v="recruit"]'); await tap('#sheet .tabs button:has-text("Deploy")');
    const lines = await js(() => { S.lists.hostile = [RIVALS[0].id]; const keep = routeLine, out = []; routeLine = (pts, c) => out.push(c); try { drawZoneRoutes(0); } finally { routeLine = keep; } return out; });
    if (!lines.includes(await js(() => ZONE_COL.front))) throw new Error("the map draws no route for the Front: " + JSON.stringify(lines));
    if (await page.locator('#sheet [data-act="wzone"]').count()) throw new Error("waves still offer a zone choice");
    await closeAll(); });
  await step("zones: targets carry over to the next day and must be confirmed before sealing", async () => { await closeAll(); if (!(await js(() => zoneV1Now()))) return;
    const r = await js(() => { const ids = RIVALS.slice(0, 3).map(r => r.id); S.lists.hostile = ids.slice(); S.tgtOk = true; pickReset(); const kept = S.lists.hostile.join() === ids.join(), needs = !targetsReady(); return { kept, needs, n: pickMax() }; });
    if (!r.kept) throw new Error("the targets did not carry over"); if (!r.needs) throw new Error("carried-over targets did not ask to be confirmed"); if (r.n !== 3) throw new Error("only " + r.n + " target slots");
    await tap('#cmdbar [data-act="openorders"]'); await tap('#sheet .tabs button:has-text("Strategy")'); await tap('#sheet [data-act="tgtkeep"]');
    if (!(await js(() => targetsReady()))) throw new Error("Keep these targets did not confirm them"); await closeAll(); });
  await step("Change or add targets stays open through refreshes and edits until closed", async () => {
    await tap('#cmdbar [data-act="openorders"][data-v="ord"]');
    const fold = "#sheet .tgtfold", summary = fold + " > summary";
    const check = async open => {
      if (await page.locator(fold).evaluate(el => el.open) !== open) throw new Error("expected target list " + (open ? "open" : "closed"));
    };
    await check(false);
    await tap(summary);
    await js(() => render());
    await check(true);
    const last = await page.locator("#sheet #tgtlist .tslot.on").last().getAttribute("data-k");
    await tap(`${fold} [data-act="lmove"][data-v="neutral"][data-k="${last}"]`);
    await check(true);
    await tap(`${fold} [data-act="lmove"][data-v="hostile"][data-k="${last}"]`);
    await check(true);
    await tap(summary);
    await js(() => renderSheet());
    await check(false);
    await closeAll();
  });
  await step("pick today's targets", async () => { await tap('#cmdbar [data-act="openorders"]'); await tap('#sheet .tabs button:has-text("Strategy")');
    for (let i = 0; i < 6 && !(await js(() => targetsReady())); i++) { const add = page.locator('#sheet [data-act="lmove"][data-v="hostile"]:visible'); if (!(await add.count())) break; await add.first().click(); await page.waitForTimeout(150); }
    if (!(await js(() => targetsReady()))) throw new Error("could not pick enough targets"); await closeAll(); });
  await step("the Daily Noticeboard shows the twist and opens contracts and targets", async () => { await closeAll(); if (await page.locator("#twistbtn").isHidden()) throw new Error("no ! button above the map");
    await tap("#twistbtn"); if (!(await page.locator("#twistpop .nbh").count())) throw new Error("the noticeboard has no heading"); await closeAll(); await page.mouse.click(5, 5);
    await tap("#twistbtn"); await tap('#twistpop [data-act="opentoday"]'); if (!(await page.locator('#sheet [data-act="cxpick"]').count())) throw new Error("the contracts tab didn't open"); await closeAll();
    await tap("#twistbtn"); await tap('#twistpop [data-act="sealgo"][data-v="strategy"]'); if (!(await page.locator("#sheet #tgtlist").count())) throw new Error("the targets didn't open"); await closeAll(); });
  await step("the base skill opens the trees: learn it, then a first tree skill", async () => { await tap('#cmdbar [data-act="openhero"]');
    if (!(await page.locator("#sheet .trunkn").count())) throw new Error("no base skill node on the hero screen");
    const before = await js(() => freePts());
    if (before > 1) {
      await tap("#sheet .trunkn"); const l = page.locator('#sheet [data-act="tlearn"]:not([disabled])'); if (!(await l.count())) throw new Error("the base skill cannot be learned");
      await l.first().click(); await page.waitForTimeout(150); if (!(await js(() => S.tree.base === 1))) throw new Error("the base skill was not learned"); if ((await js(() => freePts())) >= before) throw new Error("no point was spent");
      await tap('#sheet [data-act="tnode"][data-v="0.0"]'); if (!(await page.locator('#sheet [data-act="tlearn"]:not([disabled])').count())) throw new Error("a tree's first skill should open once the base skill is learned");
    }
    await closeAll(); });
  await step("learn a hero skill", async () => { await tap('#cmdbar [data-act="openhero"]'); const before = await js(() => freePts());
    if (before > 0 && await page.locator('#sheet [data-act="tnode"]').count()) { await page.locator('#sheet [data-act="tnode"]').last().click(); await page.waitForTimeout(150); const l = page.locator('#sheet [data-act="tlearn"]:not([disabled])'); if (await l.count()) { await l.first().click(); await page.waitForTimeout(150); if ((await js(() => freePts())) >= before) throw new Error("no point was spent"); } }
    await closeAll(); });
  await step("Seal reviews the plan and returns from a single editor", async () => {
    await closeAll(); await tap('.sealbar[data-v="seal"]');
    if (await page.locator('#sheet [data-act="testskip"], #sheet [data-act="ultarm"], #sheet [data-act="lmove"]').count()) throw new Error("second editor in Seal");
    const sealBtnsOk = await page.locator("#sheet .checks2 .btn").evaluateAll(buttons => buttons.length && buttons.every(button => {
      const src = getComputedStyle(button).borderImageSource;
      const secondary = !!button.closest("li.c-ok, li.c-info");
      return src.includes(secondary ? "btn_stone" : "btn_wax") && button.scrollWidth <= button.clientWidth + 1;
    }));
    if (!sealBtnsOk) throw new Error("missing stone/wax artwork or clipped button in #sheet .checks2 .btn");
    await tap('#sheet [data-act="sealgo"][data-v="rituals"]');
    if (!(await js(() => sheet.type === "orders" && sheet.tab === "rituals"))) throw new Error("did not reach Rituals");
    await tap('#sheet [data-act="menuback"]');
    if (!(await js(() => sheet.type === "seal"))) throw new Error("Back left Seal");
    await closeAll(); });
  await step("seal the orders", async () => { await tap('.sealbar[data-v="seal"]'); await page.waitForTimeout(200);
    if (await page.locator('#sheet [data-act="seal"][disabled]').count()) throw new Error("the seal is disabled: " + (await js(() => document.querySelector("#sheet").innerText.replace(/\s+/g, " ").slice(0, 300))));
    await tap('#sheet [data-act="seal"]'); if (!(await js(() => S.locked))) throw new Error("orders are not sealed"); });
  await step("sealed orders prevent moving walls, towers and ground traps", async () => {
    await js(() => {
      const picked = psel;
      try {
        for (const { id } of [...S.walls, ...S.traps]) {
          psel = { t: findWall(id) ? "wall" : "trap", id };
          renderPlanDock();
          if (document.querySelector('#pdock [data-act="move"]:enabled')) throw new Error("Move still available after sealing");
          const from = placedAt(id), to = [...zoneSet].find(k => !S.place[k] && !groundTrapAt(k) && routeOpen(k, id));
          A.move(id);
          if (sel || !to || !placeOnMap(id, to) || placedAt(id) !== from) throw new Error("sealed defence could be moved");
        }
      } finally { psel = picked; sel = null; renderPlanDock(); }
    });
  });
  await step("watch the battle to the end", async () => {
    await tap('#sheet [data-act="battle"]');
    await tap("#igo");
    for (const next of ["#rapgo", "#tvwgo"]) if (await page.locator(next).count()) await tap(next);
    await page.waitForFunction(() => mode === "replay" && replay?.playing, null, { timeout: 20000 });
    // The scrubber includes the extra playback time from slow motion.
    const seek = seconds => page.locator("#rscrub").evaluate((slider, t) => {
      slider.value = String(t < 0 ? Number(slider.max) + t : t);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    }, seconds);
    await tap("#rplay");
    await seek(0);
    await js(() => {
      replay.res.meta.forEach((m, k) => {
        if (m.kind !== "castle") return;
        replay.sel = k; updateInspector();
        const bar = document.getElementById("udbar"), hp = replay.res.frames[0].d[k * 4 + 2];
        if (bar.firstChild.style.width !== "100%" || bar.lastChild.textContent !== hp + " / " + hp)
          throw new Error("castle did not open at full health: " + bar.lastChild.textContent);
      });
      replay.sel = null;
    });
    await seek(20);
    if ((await page.locator("#ctrack .ct").count()) !== (await js(() => replay.res.order.length))) throw new Error("the side strip does not show every lord");
    await js(() => { const k = replay.res.meta.findIndex(m => m.kind === "champ" && m.pid !== replay.res.me); A.rfollow(String(k)); }); await page.waitForTimeout(150);
    if (!(await js(() => replay.follow != null && replay.auto && replay.res.meta[replay.follow].kind === "champ"))) throw new Error("following a hero did not work");
    { const cr = await js(() => { const g = replayTeams(replay.res); return { n: g.length, ok: g.every(x => CREST_ANIMALS.includes(x.animal)) && g.length === new Set(g.map(x => x.animal)).size, svg: crestSVG(["#c00", "#0c0"], "wolf", 20, null, true).startsWith("<svg") }; }); // team crests: every alliance has its own animal
      if (!cr.ok || !cr.svg) throw new Error("the team crests are wrong"); }
    { const hl = await js(() => { const c = buildReel(replay.res).filter(x => x.h.kind === "ult"); return { n: c.length, short: c.filter(x => x.b - x.a < 3.9 && x.b < replay.res.duration - .1).length, boxed: c.every(x => !!x.box) }; }); // highlights: the best three ultimates, framed, at least 4 seconds
      if (hl.n > 3) throw new Error("the highlights show more than 3 ultimates"); if (hl.short) throw new Error("a highlight ultimate clip is under 4 seconds"); if (!hl.boxed) throw new Error("an ultimate clip has no framing box");
    }
    // Step across the start of each betrayal on a free camera. Use the real replay tick and canvas.
    await js(() => {
      const original = replay, target = camTarget, camera = { ...cam }, ms = lastMs, fill = ctx.fillText;
      const [pid, other] = replay.res.order, labels = [], radii = new Set();
      try {
        ctx.fillText = function (text, ...args) { labels.push(String(text)); fill.call(this, text, ...args); };
        for (const bmode of ["hero", "base"]) {
          const h = { kind: "betray", bmode, pid, other, t: 5, victims: [other], taunt: "A false truce!", x: 10, y: 10 };
          if (bmode === "base") {
            h.victims.push(original.res.order[2]);
            h.bases = [{ pid: other, x: 10, y: 10, fuse: 1.4 }, { pid: h.victims[1], x: 6, y: 5, fuse: 2 }];
          }
          const res = { ...original.res, hl: [h] }, duration = bmode === "hero" ? 2.25 : 2.85;
          replay = { ...original, res, time: 4.9, vtime: 4.9, auto: false, playing: true, speed: 1 };
          camTarget = null;
          for (let i = 0; i < 11; i++) tickReplay(lastMs + 100);
          if (Math.abs(replay.time - 5.65) > .001 || Math.abs(replayTotalDur(res) - res.duration - duration * (1 / .65 - 1)) > .001)
            throw new Error(bmode + " betrayal did not keep the battle moving at 0.65×");
          labels.length = 0;
          draw(0);
          if (!labels.includes("BETRAYAL") || !labels.some(text => text.includes(h.taunt)) || !activeBetrayals(res, replay.time).includes(h) ||
              activeBetrayals(res, h.t - .01).length || activeBetrayals(res, h.t + duration + .01).length)
            throw new Error(bmode + " betrayal notification missing or shown outside the event");
          if (replay.auto || replay.follow !== original.follow || camTarget || cam.x !== camera.x || cam.y !== camera.y || cam.z !== camera.z)
            throw new Error(bmode + " betrayal moved the viewer's camera");
          // Fit the entire field and isolate the ring paths from the dagger artwork.
          Object.assign(cam, { x: 0, y: 0, z: Math.min(vw, vh) / W });
          const { beginPath, arc, stroke, fill: fillPath } = ctx, dagger = drawBetrayDagger, segments = [], tile = ts * cam.z;
          const k = res.meta.findIndex(m => m.kind === "champ" && m.pid === other) * 4, d = replayFrameAt(replay.time).d;
          const victims = h.bases || [d[k + 3] & 1 ? h : { x: d[k], y: d[k + 1] }];
          let daggers = 0, ring = false, fills = 0, strokes = 0;
          ctx.save(); ctx.resetTransform();
          try {
            drawBetrayDagger = () => daggers++;
            ctx.beginPath = () => { ring = false; beginPath.call(ctx); }; // Ignore the gold accents between arcs.
            ctx.fill = () => { if (ring) fills++; }; ctx.stroke = () => { if (ring) strokes++; };
            ctx.arc = (x, y, r, start, end) => {
              ring = true;
              if (r > 0 && start < end && end - start < Math.PI / 2) { radii.add(r); segments.push(ctx.getTransform()); }
            };
            drawBetrayMarkers(h, res, replay.time);
          } finally { ctx.restore(); Object.assign(ctx, { beginPath, arc, stroke, fill: fillPath }); drawBetrayDagger = dagger; Object.assign(cam, camera); }
          if (fills || radii.size !== 1 || daggers !== victims.length || segments.length !== 4 * victims.length || strokes < 2 * segments.length ||
              victims.some(({ x, y }) => segments.filter(p => Math.abs(p.e - x * tile) < .01 && Math.abs(p.f - y * tile) < tile).length !== 4))
            throw new Error(bmode + " betrayal needs one dagger and four unfilled ring segments around each victim");
        }
      } finally {
        ctx.fillText = fill; lastMs = ms; replay = original; camTarget = target; Object.assign(cam, camera); updateReplayUI();
      }
    });
    if (!(await page.locator("#ud .ud-fol").count())) throw new Error("the unit panel has no Follow");
    await js(() => {
      const src = replaySrc(replay.follow), panel = document.createElement("div");
      for (const charm of [0, 3]) {
        const hero = { ...src, m: { ...src.m, gear: { weapon: 3, armour: 3, charm } } };
        panel.innerHTML = dockHTML(hero);
        const slots = panel.querySelectorAll(".ud-sl.gear");
        if (slots.length !== (charm ? 1 : 0) || (charm && slots[0].dataset.v !== "g:charm") ||
            dockTip(hero, "g:weapon") || dockTip(hero, "g:armour") || !!dockTip(hero, "g:charm") !== !!charm)
          throw new Error("a selected hero should show only the equipped charm from the Armoury");
      }
    });
    { const ly = await js(() => { const rb = document.getElementById("rbar").getBoundingClientRect(), lv = document.querySelector('#rbar [data-act="rexit"]').getBoundingClientRect(), ud = document.getElementById("ud").getBoundingClientRect(); return { rbBot: Math.round(rb.bottom), lvTop: Math.round(lv.top), lvBot: Math.round(lv.bottom), udTop: Math.round(ud.top), ok: lv.height > 10 && rb.bottom <= ud.top + 1 && lv.bottom <= ud.top + 1 && lv.top >= 0 }; });
      if (!ly.ok) throw new Error("replay controls overlap the unit panel: " + JSON.stringify(ly)); }
    await seek(-2); await tap("#rplay");
    await page.waitForFunction(() => !replay || replay.done, null, { timeout: 30000 }); });
  await step("the battle report shows every lord and opens their builds", async () => { await page.waitForTimeout(1500); for (let i = 0; i < 6; i++) { const c = page.locator('button:has-text("Continue"):visible'); if (await c.count()) { await c.first().click(); await page.waitForTimeout(600); } }
    await closeAll(); await js(() => { sheet = { type: "report" }; render(); }); if ((await page.locator("#sheet .rrow.hs").count()) < 2) throw new Error("the scoreboard has too few lords");
    await tap('#sheet [data-act="rkit"][data-v="*"]'); if ((await page.locator("#sheet .kitwrap").count()) < 2) throw new Error("Show all builds opened no builds"); await closeAll(); });
  await step("emoji on screen are drawn as the game's own icons", async () => { await js(() => { sheet = { type: "report" }; render(); }); await page.waitForTimeout(100);
    const r = await js(() => ({ glyphs: document.querySelectorAll("#sheet .glyph svg").length, left: /[\u{1F947}-\u{1F949}\u{1F4A5}\u2620\u2694]/u.test(document.getElementById("sheet").innerText) }));
    if (!r.glyphs) throw new Error("the report shows no drawn icons"); if (r.left) throw new Error("medal or stat emoji are still showing on the report"); await closeAll(); });
  await step("the share card: the report's Share button builds the picture and the text", async () => { await js(() => { sheet = { type: "report" }; render(); });
    if (!(await page.locator('#sheet [data-act="rshare"]').count())) throw new Error("the report has no Share button");
    const r = await js(async () => { const s = shareStory("practice"), t = shareText(s), cv = await shareCanvas(s); return { t, w: cv.width, h: cv.height, rows: s.table.length }; });
    if (!/won the day/.test(r.t) || !/day \d/i.test(r.t)) throw new Error("the share text has no winner or day: " + r.t); if (r.w !== 1080 || r.h !== 1350 || r.rows < 2) throw new Error("the share picture is wrong"); await closeAll(); });
  await step("the results screens appear and close", async () => { await page.waitForTimeout(1500); for (let i = 0; i < 6; i++) { const c = page.locator('button:has-text("Continue"):visible'); if (await c.count()) { await c.first().click(); await page.waitForTimeout(600); } }
    await closeAll(); });
  await step("the Allies screen shows the alliances, who stands alone and the history", async () => { await js(() => { if (mode === "replay") leaveBattle(); sheet = null; render(); }); await closeAll();
    await tap('#cmdbar [data-act="openorders"][data-v="alli"]'); await tap('#sheet .tabs button:has-text("War Alliances")'); const t = await js(() => document.querySelector("#sheet").innerText);
    if (!/Alliances in the war/i.test(t)) throw new Error("no alliance overview"); if (!/Standing alone|Alliance/i.test(t)) throw new Error("no alliance cards");
    if (await js(() => (S.allyLog || []).length && !document.querySelector("#sheet .ahist") && allyHistory().length)) throw new Error("the alliance history is missing"); await closeAll(); });
  await step("the How to play guide: chapter tabs, the tour's ring and every picture", async () => { await closeAll();
    await js(() => { if (mode === "replay") leaveBattle(); sheet = null; render(); }); await closeAll(); await js(() => startWizard(true, 0)); await page.waitForTimeout(200);
    await tap("#wnext"); if (!(await js(() => /How to win/i.test(document.querySelector("#wiz").innerText) && document.querySelectorAll("#wiz .gcall-item").length >= 3))) throw new Error("the How to win callout page did not open");
    for (const ch of await js(() => GUIDE.map(c => c.id))) { await tap(`#wiz [data-gch="${ch}"]`); if (!(await js(c => document.querySelector("#wiz .gtabs .on").dataset.gch === c, ch))) throw new Error("the " + ch + " tab did not open"); }
    await tap('#wiz [data-gch="army"]'); await page.waitForTimeout(300); const rg = await js(() => [document.getElementById("wizring").style.display, mode, !!document.querySelector('#cmdbar [data-act="opencastle"][data-v="keep"]'), document.getElementById("commands").hidden]); if (rg[0] !== "block") throw new Error("the tour did not ring the Base button " + JSON.stringify(rg));
    await tap("#wskip"); if (await js(() => !!document.getElementById("wiz"))) throw new Error("Skip did not close the tour");
    const shots = await js(() => [...new Set(GUIDE.flatMap(c => c.pages).filter(p => p.shot).map(p => p.shot))]);
    for (const n of shots) { const ok = await js(async n => { const im = new Image(); im.src = "guide/" + n + ".webp"; try { await im.decode(); return im.naturalWidth > 100; } catch { return false; } }, n); if (!ok) throw new Error("the guide picture " + n + " is missing"); }
    const bad = await js(() => GUIDE.flatMap(c => c.pages).filter(p => p.shot && !(p.keys && p.keys.length)).map(p => p.t)); if (bad.length) throw new Error("pictures without numbered lines: " + bad.join(", "));
    await js(() => { sheet = { type: "guide", pg: 0 }; render(false); }); await tap('#sheet [data-act="gch"][data-v="rivals"]'); if (!(await js(() => /Contracts/.test(document.querySelector("#sheet").innerText)))) throw new Error("the book's Allies tab did not open"); await closeAll(); });
  await step("the war's end: the crowning plays, the results open a lord's stats and build tabs, and Hall of Fame shows war gains", async () => { await closeAll();
    await js(() => { if (mode === "replay") leaveBattle(); sheet = null; render(); });
    // a finished war made from the practice battle just fought: seven days of the same result
    await js(() => { const R = LASTP || {}, res = (R.results || []).map(r => Object.assign({}, r)), plans = buildPlans(); const battles = {};
      for (let d = 1; d <= 7; d++) battles["2026-01-0" + d] = { week: "2026-01-01", results: res, inputs: { plans, N } };
      window.__pw = { war: 3, battles }; });
    await js(() => warCrowning(window.__pw)); await page.waitForTimeout(400);
    if (!(await js(() => !!document.querySelector(".crowning .cr-podium .cr-p1")))) throw new Error("the crowning shows no podium");
    await page.waitForTimeout(7200); if (!(await js(() => document.querySelector(".crowning").classList.contains("won") && document.querySelectorAll(".crowning .cr-pod.crowned").length >= 2))) throw new Error("the crowns were not placed");
    await tap(".crowning #crgo"); if (await js(() => !!document.querySelector(".crowning"))) throw new Error("Continue did not close the crowning");
    await js(() => { LIVE.prevWar = window.__pw; LIVE.uid = LIVE.uid || "you"; openWarEnd(); }); await page.waitForTimeout(300);
    if (!(await js(() => !!document.querySelector(".crowning")))) throw new Error("the crowning did not play the first time the war results opened");
    await tap(".crowning #crgo"); await js(() => { openWarEnd(); }); await page.waitForTimeout(200);
    if (await js(() => !!document.querySelector(".crowning"))) throw new Error("the crowning played a second time");
    const pid = await js(() => warSummary(window.__pw).rank[0].pid); await tap(`#sheet [data-act="wlord"][data-v="${pid}"]`);
    if (!(await js(() => /Net worth/.test(document.querySelector("#sheet .wdet").innerText)))) throw new Error("the lord's stats have no net worth");
    for (const t of ["skills", "items", "army", "ups"]) { await tap(`#sheet [data-act="wltab"][data-v="${t}"]`); if (!(await js(() => document.querySelector("#sheet .wtab-body").children.length > 0))) throw new Error("the " + t + " tab is empty"); }
    await js(() => { LIVE.prevWar = null; sheet = null; render(); });
    if (!(await js(() => { const html = campaignBoardRowsHTML([{ pid: "you", name: "You", pts: 5 }], { war: 3, top: [{ pid: "you", name: "You", pts: 50 }] }); return !/cmedal|Crowns/.test(html) && /\+3/.test(html); }))) throw new Error("Hall of Fame should show war gains without crowns"); });
  await step("signed in with no war, closing a screen goes to the friends game screen, not the practice board", async () => {
    const r = await js(() => { const hadDS = "DS" in window, ds = window.DS, picked = PRACTICE_PICKED, loaded = LIVE.configLoaded, gm = gameMode;
      window.DS = Object.assign({}, ds || {}, { user: { uid: "walkthrough" } }); LIVE.configLoaded = true; gameMode = "practice"; PRACTICE_PICKED = false;
      const noWar = noWarBoard(); PRACTICE_PICKED = true; const chosen = noWarBoard();
      PRACTICE_PICKED = picked; LIVE.configLoaded = loaded; gameMode = gm; if (hadDS) window.DS = ds; else delete window.DS;
      return { noWar, chosen }; });
    if (!r.noWar) throw new Error("with no war, closing a screen would show the practice board");
    if (r.chosen) throw new Error("a chosen practice game should still show its board"); });
  await step("practice replays after a reload use the saved battle and preserve the campaign", async () => {
    const saved = await js(() => {
      S.items = ["rapier"]; S.gold = 200; S.cls = LASTP.plans[0].cls === "mage" ? "rogue" : "mage";
      save();
      return { history: JSON.stringify(S.pHist), cls: LASTP.plans[0].cls };
    });
    await page.reload(); await page.waitForFunction(() => window.__stateReady);
    if (!await js(() => S.gold === 200 && S.items.includes("rapier") && !!LASTP)) throw new Error("reload changed the balance, sword or report");
    await js(() => { sheet = { type: "report", id: "practice" }; render(); });
    await tap('#sheet [data-act="rreelm"]');
    await page.waitForFunction(() => replay && replay.reel, null, { timeout: 10000 });
    const ok = await js(({ history, cls }) => {
      const r = replay.res.results.find(x => x.pid === "you");
      return r.cls === cls && r.gold === LASTP.gold.you && JSON.stringify(S.pHist) === history &&
        S.gold === 200 && S.items.includes("rapier") && practiceBoard(DAY).you === r.points;
    }, saved);
    if (!ok) throw new Error("a replay changed history or fought with new orders");
  });
  await step("an old battle uses the original map and restores the planning board on exit", async () => {
    const engineId = require("../functions/lib/replay-engine.js").currentEngine().id;
    const ok = await js(async engineId => {
      if (replay) leaveBattle();
      const planning = { size: N, castle: CASTLE.join(), placed: JSON.stringify(S.place) };
      const day = "2026-12-18", players = Object.fromEntries(["you", "a", "b", "c"].map((uid, i) =>
        [uid, { fromWeek: day, joinedAt: i + 1, bot: true, state: { week: day, cls: "warrior" } }]));
      const war = { config: { startDate: day, tz: "UTC", lockHour: 20, maxPlayers: 4 }, players, battles: {} };
      LIVE.uid = "you"; LIVE.config = war.config;
      const b = LIVE.battles[day] = fightDay(war, day, 0);
      b.engineId = engineId;
      const url = new URL("assets/replays/" + engineId + ".js", location.href).href;
      const cache = await caches.open(ENGINE_CACHE);
      await cache.delete(url);
      const original = b.resultHash, report = sheet = { type: "report", id: day };
      const notify = DS.reportMismatch, fetch = window.fetch;
      let loads = 0, mismatches = 0;
      DS.reportMismatch = () => mismatches++;
      window.fetch = (...args) => { if (args[0] === url) loads++; return fetch(...args); };
      try {
        b.resultHash = "bad-result";
        await watchLiveBattle(day, "reel");
        if (replay || sheet !== report || mismatches !== 1) throw new Error("Divergent replay reached playback");
        b.resultHash = original;
        await watchLiveBattle(day, "results");
        if (!replay || loads !== 1) throw new Error("A second watch must reuse the verified engine");
      } finally {
        DS.reportMismatch = notify;
        window.fetch = fetch;
        b.resultHash = original;
      }
      const during = N === b.inputs.N && N !== planning.size && CASTLE.join() === b.inputs.plans.find(p => p.pid === LIVE.uid).castle.join();
      leaveBattle();
      return during && N === planning.size && CASTLE.join() === planning.castle && JSON.stringify(S.place) === planning.placed;
    }, engineId);
    if (!ok) throw new Error("watching the battle used the wrong map or changed orders");
  });
  await step("the replay shows six active items and follows the Rapier backpack through drops, pickups and rewinds", async () => {
    await js(() => {
      const L = seatLayout(4, true), ids = ["a", "b", "c", "d"];
      const plans = ids.map((pid, i) => ({
        pid, name: pid, cls: i % 2 ? "rogue" : "mage", level: i % 2 ? 25 : 1, castle: L.castles[i],
        pieces: [{ kind: "champ", r: i < 2 ? 6 : 10, c: 8 }], targets: [ids[i ^ 1]],
        items: i % 2 ? ["gauntlets", "whetstone", "daedalus", "boots", "jerkin", "buckler"] : ["rapier"],
        ranks: {}, tree: i % 2 ? { ...emptyTree(), base: 1, b1: [4, 4, 0, 0, 0, 0] } : emptyTree(),
        unitUp: {}, gear: {}, pacts: [], rules: [], prio: PRIORITIES.slice(), front: "assault", temper: "steady",
        balV5: true, itemV5: true, itemV6: true, tuneV1: true, timeV1: true, lvlV2: true, zoneV1: true, ordV2: true, skV2: true
      }));
      plans[2].items = ["herbs", "rapier", "buckler", "net", "boots", "salve"];
      plans[2].rapierPack = "whetstone";
      const res = runBattle(plans, 42, { N: L.N, duel: {}, heroV3: true, ultV2: true, balV2: true, balV3: true, balV4: true, dayNo: 1 });
      res.names = Object.fromEntries(ids.map(id => [id, id])); res.me = "a";
      replay = { res, time: 0, playing: false, speed: 1, auto: false };
      mode = "replay"; sheet = sel = camTarget = null; render(); buildReplayUI();
      const hero = pid => res.meta.findIndex(m => m.kind === "champ" && m.pid === pid);
      const after = res.frames.find(f => f.d[4 * hero("b") + 3] & 256);
      if (!after) throw new Error("fixture had no pickup");
      const inspect = (pid, time, expected, packed = null) => {
        replay.sel = hero(pid); replay.time = time; updateInspector();
        const items = [...document.querySelectorAll("#ud [data-it]")].map(el => el.dataset.it);
        const bag = document.querySelector("#ud [data-packed]");
        if (items.join() !== expected.join() || (bag?.dataset.packed || null) !== packed) throw new Error(pid + " at " + time + " held " + items);
        if (Number(document.querySelector("#udatk .iatk")?.textContent || 0) !== itemAtk(expected, "2026-12-21")) throw new Error("wrong item attack bonus at " + time);
      };
      inspect("a", 0, ["rapier"]); inspect("a", after.t, []);
      const opening = plans[1].items, equipped = opening.map(k => k === "whetstone" ? "rapier" : k);
      inspect("b", 0, opening); inspect("b", after.t, equipped, "whetstone");
      replay.tip = document.querySelector("#ud [data-packed]").dataset.v; updateInspector();
      if (!/inactive/i.test(document.querySelector("#udtip").textContent)) throw new Error("backpack tooltip did not explain inactive item");
      inspect("b", 0, opening);
      if (replay.tip) throw new Error("rewind kept a stale backpack tooltip");
      const dropped = res.frames.find(f => !(f.d[4 * hero("c") + 3] & 256));
      if (!dropped) throw new Error("fixture had no backpack restoration");
      inspect("c", 0, plans[2].items, "whetstone");
      inspect("c", dropped.t, plans[2].items.map(k => k === "rapier" ? "whetstone" : k));
      inspect("c", 0, plans[2].items, "whetstone");
      inspect("a", 0, ["rapier"]);
    });
  });
  await step("Shaman totems can be inspected separately in a replay, even after rewinding", async () => {
    await js(() => {
      const side = (pid, cls, tree, c, rows, type, col) => ({
        pid, name: pid, me: pid === "a", color: pid === "a" ? "#2f5fa8" : "#c94746", cls, level: 12,
        castle: pid === "a" ? [18, 10] : [2, 10],
        pieces: [{ kind: "champ", r: 10, c }, ...rows.map(r => ({ kind: "unit", type, r, c: col }))],
        ranks: {}, tree, gear: {}, defences: {}, items: [], pacts: [], rules: [], prio: ["Nearest enemy"],
        balV5: true, lvlV2: true, tuneV1: true, stance: "aggressive", noRetreat: true, ultArm: true
      });
      const tree = emptyTree(); tree.base = 1; tree.b2 = [4, 4, 0, 2, 0, 1];
      const plans = [Object.assign(side("a", "shaman", tree, 7, [8, 9, 10, 11], "knight", 8), { items: ["heart"], gear: { armour: 2 } }),
        Object.assign(side("b", "mage", emptyTree(), 13, [7, 8, 9, 11, 12, 13], "mage", 12), { gear: { weapon: 3, armour: 2 }, unitUp: { mage: 2 } })];
      const res = runBattle(plans, 13, { duel: {}, N: 21, heroV3: true, ultV2: true, balV2: true, balV3: true, balV4: true, dayNo: 4 });
      res.names = { a: "You", b: "Rival" }; res.me = "a";
      replay = { res, time: 0, playing: false, speed: 1, done: false, logN: -1, auto: false };
      mode = "replay"; sheet = sel = camTarget = null; render(); buildReplayUI();
      const titan = res.meta.findIndex(m => m.key === "relic");
      const pulse = res.events.find(e => e.ty === "totemPulse" && e.targets.length && e.t > res.meta[titan].born);
      const broken = res.events.find(e => e.shatter && res.meta[e.id].gt);
      // Sample the light alone, before the map and units obscure its edges.
      ctx.save();
      try {
        ctx.resetTransform();
        const brightness = strength => {
          ctx.clearRect(0, 0, 6 * ts, 6 * ts);
          drawGroundingField(3 * ts, 3 * ts, strength, 2, pulse.id);
          const alpha = x => ctx.getImageData(x * ts, 3 * ts, 1, 1).data[3];
          if (alpha(.5) > 20 || alpha(5.5) > 20) throw new Error("Grounding Totem has a hard edge at 2.5 tiles");
          return alpha(3);
        };
        const resting = brightness(0);
        if (!resting || brightness(.8) <= resting) throw new Error("Grounding Totem glow did not pulse");
      } finally { ctx.restore(); }
      const inspect = (k, title, at) => {
        replay.time = at; drawReplay(0);
        const { d } = replayFrameAt(at);
        pickInReplay(d[4 * k] + (k === titan ? titanOffset(k) : 0), d[4 * k + 1] - (k === titan ? .35 : .1));
        if (replay.sel !== k || document.querySelector("#ud .ud-nm b")?.textContent !== title ||
            !document.querySelector("#ud .ud-por img")) throw new Error("Missing or incorrect panel for " + title);
      };
      inspect(pulse.id, "Grounding Totem", pulse.t + .3);
      if (!document.querySelector("#ud").textContent.includes("2.5 tiles")) throw new Error("Grounding Totem range missing from inspector");
      inspect(titan, "Totem of the Titan", pulse.t + .3);
      replay.time = broken.t + .2; drawReplay(0);
      inspect(broken.id, "Grounding Totem", broken.t - .3);
    });
  });
  await step("hosts can opt into auto-advance and players see the warning before sealing", async () => {
    // Use the in-memory database for these friends-war steps. The server tests cover fighting the battle.
    await page.reload(); await page.waitForFunction(() => window.__stateReady);
    await js(() => {
      window.DS = null;
      window.__warStore = {};
      Object.assign(LIVE, { db: { ...sandboxDb(window.__warStore).db, serverBattles: true }, uid: "you", isOwner: true,
        config: null, configLoaded: true, players: {}, playersLoaded: true, battles: {} });
      sheet = { type: "game" }; openWarPanel("create");
    });
    const create = page.locator("#sheet #lobbyautostart"), control = page.locator("#sheet #lobbyautostart");
    if (await create.isChecked()) throw new Error("auto-advance should default to off");
    await create.check();
    await tap('#sheet [data-act="lobbysave"]');
    await js(() => {
      if (!LIVE.config?.autoStart || !LIVE.players.you) throw new Error("creating the war lost the setting");
      sheet = null; S.ob = 0; LIVE.players.you.pending = false; finishLobbyEdit(false);
      LIVE.players.bot = { nick: "Thorn", bot: true, fromWeek: "0000-00-00", joinedAt: Date.now(), state: { cls: "mage" } };
      LIVE.players.rival = { nick: "Wren", bot: true, fromWeek: "0000-00-00", joinedAt: Date.now() + 1, state: { cls: "mage" } };
      LIVE.isOwner = false; renderLobby(); renderSheet();
      const hall = document.getElementById("lobby");
      if (hall.querySelector("#lobbyautostart") || !hall.innerText.includes("Auto-advance on")) throw new Error("guests must see the rule without host controls");
      if (!hall.querySelector(".lset-lock") || hall.querySelector('[data-act="waropen"][data-v="schedule"]')) throw new Error("guests must see locked War settings");
      if (!hall.querySelector(".lmap-svg")) throw new Error("missing battlefield minimap in War settings");
      LIVE.isOwner = true; renderLobby();
      if (!hall.querySelector('[data-act="waropen"][data-v="schedule"]')) throw new Error("host must see Change button on War settings");
    });
    await tap('#lobby [data-act="lobbymodeinfo"]');
    if (!await page.locator("#lobby .lmode-rules").isVisible()) throw new Error("mode info button did not expand mode rules");
    await tap('#lobby [data-act="lobbymodeinfo"]');
    if (await page.locator("#lobby .lmode-rules").count()) throw new Error("mode info button did not collapse mode rules");
    if (!await page.locator('#lobby [data-act="waropen"][data-v="start"]').isDisabled()) throw new Error("war should not start before seated humans are ready");
    if (!await page.locator('#lobby .lcard.me [data-act="lobbyready"]').isDisabled()) throw new Error("ready should be disabled before hero is selected");
    if (await page.textContent('#lobby .lcard.me [data-act="lobbyedit"]') !== "Choose hero") throw new Error("missing inline Choose hero button before hero is set");
    await js(() => { S.heroWar = curWarNo(); renderLobby(); });
    if (await page.locator('#lobby .lcard.me [data-act="lobbyready"]').isDisabled()) throw new Error("ready should be enabled once hero is set");
    await tap('#lobby .lcard.me [data-act="lobbyready"]');
    if (await page.locator('#lobby [data-act="waropen"][data-v="start"]').isDisabled()) throw new Error("war should be startable once seated humans are ready");
    await checkWaxButtons("#lobby .warlink");
    if (await page.textContent('#lobby .lcard.me [data-act="lobbyedit"]') !== "War profile") throw new Error("missing inline War profile button in the Muster Hall");
    await tap('#lobby [data-act="lobbyedit"]');
    if (await page.textContent("#lobby h2") !== "War profile") throw new Error("registration editor has the wrong heading");
    await checkDecision("lobbyback", "register", "#lobby");
    const bannerBefore = await js(() => JSON.stringify(S.banner));
    await checkWaxButtons('#lobby [data-act="lobbyban"], #lobby [data-act="register"]');
    if (!await page.locator('#lobby .swatches.team').isVisible()) throw new Error("army colours are hidden");
    await page.fill("#lobby #taunt-tv", "Victory!");
    await page.fill("#lobby #taunt-te", "Yield!");
    await tap("#lobby .wp-register summary");
    await page.fill('#lobby [data-wp-register="tc"]', "Rubble!");
    await page.fill('#lobby [data-wp-register="th"][data-uid="bot"]', "Your move!");
    if ((await page.locator("#lobby .wp-register").innerText()).includes("Mage")) throw new Error("registration revealed a hero class");
    await tap('#lobby [data-act="lobbyban"]');
    if (await page.locator('#sheet #taunt-tv, #sheet #taunt-te').count()) throw new Error("duplicate taunt fields in banner editor");
    const checkShields = () => js(async () => {
      for (const [key, count] of [["pat", 6], ["em", 7]]) {
        const buttons = [...document.querySelectorAll(`#sheet button[data-act="bset"][data-v="${key}"]`)];
        if (buttons.length !== count || !buttons.some(b => b.dataset.k === S.banner[key])) throw new Error("missing banner choices for " + key);
        await Promise.all(buttons.map(b => b.querySelector("img").decode()));
        for (const b of buttons) {
          if (!b.querySelector("img").offsetWidth || b.getAttribute("aria-pressed") !== String(b.dataset.k === S.banner[key]))
            throw new Error("missing shield or wrong selection for " + b.dataset.k);
        }
      }
    });
    await checkShields();
    await tap('#sheet [data-act="bset"][data-v="pat"][data-k="stripe"]');
    await tap('#sheet [data-act="bset"][data-v="em"][data-k="tower"]');
    await checkShields();
    await tap('#sheet [data-act="lobbydone"]');
    if (await page.inputValue("#lobby #taunt-tv") !== "Victory!" || await page.inputValue("#lobby #taunt-te") !== "Yield!" || await js(() => S.banner.pat !== "stripe" || S.banner.em !== "tower")) throw new Error("banner edit lost the registration draft");
    if (await page.inputValue('#lobby [data-wp-register="tc"]') !== "Rubble!" || await page.inputValue('#lobby [data-uid="bot"][data-wp-register]') !== "Your move!") throw new Error("banner edit lost the target lines");
    await tap('#lobby [data-act="lobbyback"]');
    if (await js(() => JSON.stringify(S.banner)) !== bannerBefore) throw new Error("cancel kept the banner or taunts");
    await tap('#lobby [data-act="waropen"][data-v="host"]');
    await tap('#sheet [data-act="waropen"][data-v="schedule"]');
    if (!await control.isChecked()) throw new Error("Muster Hall did not show the saved setting");
    await control.uncheck();
    await checkDecision("wardiscard", "lobbysave");
    if (!await js(() => {
      const footer = document.querySelector("#paper > .decision-footer"), body = document.querySelector("#paper .body");
      return footer && body.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top + 1;
    })) throw new Error("setup footer overlaps the fields");
    await tap('#sheet [data-act="lobbysave"]');
    if (await js(() => LIVE.config.autoStart !== false)) throw new Error("the host could not turn auto-advance off");
    await control.check();
    if (await page.locator('#sheet [data-v="start"]').count()) throw new Error("unsaved setup can start");
    await tap('#sheet [data-act="lobbysave"]');
    await tap('#sheet [data-act="waropen"][data-v="start"]');
    await js(() => renderLobby()); // a roster update during review
    await checkDecision("warcancel", "lobbybegin", "#sheet.pop");
    await tap('#sheet [data-act="lobbybegin"]');
    await js(() => {
      if (!isLive() || !LIVE.config.autoStart) throw new Error("starting the war lost the setting");
      openWarPanel("schedule");
      if (document.querySelector("#sheet #lobbyautostart")) throw new Error("auto-advance can be changed after registration closed");
      sheet = { type: "game" }; renderSheet();
      if (document.querySelector("#sheet .fg-seal b")?.textContent !== "0 of 1") throw new Error("a bot counts towards auto-advance");
      sheet = { type: "seal" }; renderSheet();
      if (!document.querySelector("#sheet").innerText.includes("start the battle now")) throw new Error("no early battle warning");
    });
  });
  const profile = '#sheet [data-act="waropen"][data-v="identity"]';
  const back = '#sheet header [data-act="menuback"]';
  await step("War profile on Day 1 keeps the taunt draft while editing the banner", async () => {
    await js(() => { sheet = null; renderSheet(); });
    await tap('#chips [data-act="open"][data-v="menu"]');
    await tap('#sheet [data-act="open"][data-v="game"]');
    if (await page.textContent(profile) !== "War profile") throw new Error("missing War profile in Current war");
    await tap(profile);
    await page.fill("#wp-tv", "Hold the gate!");
    await tap('#sheet [data-act="warbanner"]');
    if (await page.locator("#sheet #taunt-tv, #sheet #taunt-te").count()) throw new Error("duplicate taunt editor in the coat of arms");
    await tap('#sheet [data-act="bset"][data-k="chevron"]');
    await tap('#sheet [data-act="lobbydone"]');
    if (await page.inputValue("#wp-tv") !== "Hold the gate!" || !await js(() => S.banner.pat === "chevron" && !S.locked))
      throw new Error("returning from the banner lost the draft or changed the seal");
    await tap(back);
    await tap('#sheet [data-act="wpdiscard"]');
  });
  await step("War profile previews, saves and discards taunts without changing sealed orders", async () => {
    const orders = await js(async () => {
      const startDate = liveClock().planDay;
      Object.assign(LIVE.config, { lobby: false, startDate, planDay: addDays(startDate, 3), autoStart: false });
      liveChanged();
      await sealLiveOrders();
      const saved = window.__warStore["players/you"];
      if (DAY !== 4 || !S.locked || !saved.plans[S.day]?.sealed) throw new Error("Day 4 seal failed");
      Object.assign(LIVE.players.you, structuredClone(saved));
      return JSON.stringify(saved.plans[S.day]);
    });
    await tap(profile);
    if (await page.locator('#sheet [data-act="warbanner"]').count() || await page.inputValue("#wp-tv")) throw new Error("banner still editable or discarded draft restored");
    const bubble = page.locator("#sheet .wp-stage .vbubble");
    await page.fill("#wp-tv", "W".repeat(40));
    await js(() => liveChanged()); // a roster update while the player is typing
    if (await bubble.textContent() !== "W".repeat(40) || await page.textContent("#sheet .wp-line.chosen .wp-count") !== "40 / 40" ||
        await js(() => document.getElementById("wp-tv").maxLength !== TAUNT_MAX || !!S.banner.tv)) throw new Error("a live update lost or committed an unsaved taunt");
    await page.fill("#wp-tv", "The crown fits!");
    await page.fill("#wp-te", "Was that your best wall?");
    if (await bubble.textContent() !== "Was that your best wall?") throw new Error("preview did not follow the active field");
    await tap(back);
    await tap('#sheet [data-act="wpkeep"]');
    await tap('#sheet [data-act="wpsave"]');
    await page.locator("#sheet .wp-effect.saved").waitFor({ timeout: 5000 });
    await tap(back);
    await tap(profile);
    if (await page.inputValue("#wp-tv") !== "The crown fits!" || await page.inputValue("#wp-te") !== "Was that your best wall?") throw new Error("saved taunts missing on reopen");
    await tap('#sheet [data-act="wpclear"][data-v="tv"]');
    if (await page.inputValue("#wp-tv") || await bubble.textContent() !== await js(() => tauntOf({ meta: [] }, LIVE.uid, "tv"))) throw new Error("clearing a taunt did not preview the default");
    await tap(back);
    await tap('#sheet [data-act="wpdiscard"]');
    await tap(profile);
    const intact = await js(original => {
      const saved = window.__warStore["players/you"];
      return S.locked && saved.state.locked && JSON.stringify(S.sealedSnap) === original && JSON.stringify(saved.plans[S.day]) === original &&
        saved.state.banner.tv === "The crown fits!" && saved.state.banner.te === "Was that your best wall?";
    }, orders);
    if (!intact || await page.inputValue("#wp-tv") !== "The crown fits!") throw new Error("taunt edits changed the seal or discarding changed saved taunts");
  });
  await step("War profile saves a castle line and separate rival lines with an elimination fallback", async () => {
    const targets = '#sheet [data-act="wptab"][data-v="targets"]', bubble = page.locator("#sheet .wp-stage .vbubble");
    const sealed = await js(() => JSON.stringify(S.sealedSnap));
    await tap(targets);
    if (await bubble.textContent() !== "Was that your best wall?" || await page.locator("#wp-target option").count() !== 2)
      throw new Error("blank castle line did not use the default, or wrong targets");
    await page.fill("#wp-tc", "Down it comes!");
    await page.selectOption("#wp-target", "bot");
    await page.fill("#wp-th", "A thorn in my side!");
    await js(() => liveChanged());
    await page.selectOption("#wp-target", "rival");
    if (await page.inputValue("#wp-th") || await bubble.textContent() !== "Was that your best wall?") throw new Error("one mage inherited another mage's line");
    await page.fill("#wp-th", "Fly away, Wren!");
    await tap('#sheet [data-act="wptab"][data-v="defaults"]');
    await tap(targets);
    await page.selectOption("#wp-target", "bot");
    if (await page.inputValue("#wp-th") !== "A thorn in my side!" || await page.inputValue("#wp-tc") !== "Down it comes!") throw new Error("switching targets lost edits");
    await tap('#sheet [data-act="wpsave"]');
    await page.locator("#sheet .wp-effect.saved").waitFor({ timeout: 5000 });
    await tap(back); await tap(profile); await tap(targets);
    await page.selectOption("#wp-target", "rival");
    if (await page.inputValue("#wp-th") !== "Fly away, Wren!" || await page.inputValue("#wp-tc") !== "Down it comes!") throw new Error("target lines missing on reopen");
    await tap('#sheet [data-act="wpclear"][data-v="th"]');
    if (await bubble.textContent() !== "Was that your best wall?") throw new Error("clear did not restore the default preview");
    await tap('#sheet [data-act="wpsave"]');
    await page.locator("#sheet .wp-effect.saved").waitFor({ timeout: 5000 });
    if (!await js(original => {
      const saved = window.__warStore["players/you"].state.banner;
      return saved.th.length === 1 && heroTaunt(saved, "bot") === "A thorn in my side!" && saved.tc === "Down it comes!" &&
        saved.te === "Was that your best wall?" && S.locked && JSON.stringify(S.sealedSnap) === original;
    }, sealed)) throw new Error("clearing one target changed another line or the seal");
  });
  await step("scouting and the report agree on a Rapier pickup into a full pack", async () => {
    await js(() => {
      const { week, planDay } = liveClock(), day = addDays(planDay, -1);
      const rival = { pid: "rival", cls: "mage", level: 7, pieces: [], items: ["boots", "jerkin", "herbs", "buckler", "net", "salve"] };
      const plans = [{ pid: "you", cls: S.cls, items: ["rapier"] }, rival];
      LIVE.players.rival.plans = { [day]: { ...rival, sealed: true } };
      LIVE.battles[day] = { week, day: DAY - 1, inputs: { plans }, gain: { rival: 2 },
        rapiers: [{ from: "you", to: "rival" }], santaKill: { pid: "you", item: "thornmail" },
        results: plans.map(({ pid, cls }, i) => ({ pid, cls, points: 10 - i, place: i + 1 })) };
      refreshLiveWorld();
      sheet = { type: "report", id: day, rkit: { rival: true, you: true } }; renderSheet();
    });
    const kit = page.locator('#sheet .rcard:has([data-act="rinsp"][data-v="rival"])');
    if (await kit.locator(".kt.it").count() !== 6 || !await kit.getByLabel("Divine Rapier").count() ||
        !await kit.getByLabel("Boots of Speed").count() || !await kit.locator('[data-packed="jerkin"]').count() ||
        !await page.locator("#sheet .rcard.me").getByLabel("Spiked Mail").count()) throw new Error("incorrect items in the report");
    await tap('#sheet [data-act="rinsp"][data-v="rival"]');
    if (!/level 9/i.test(await page.innerText("#sheet")) || !await page.locator('#sheet .islot[title="Divine Rapier"]').count() ||
        !await page.locator('#sheet [data-packed="jerkin"]').count()) throw new Error("incorrect final build");
    await js(() => { sheet = { type: "rhero", id: "rival", tab: "items" }; renderSheet(); });
    const text = await page.innerText("#sheet");
    if (!text.includes("Level 9") || !text.includes("Divine Rapier") || !text.includes("Boots of Speed") ||
        !await page.locator('#sheet [data-packed="jerkin"]').count()) throw new Error("scouting still shows the opening build");
  });
  await step("report cast times jump to the right hero, rewind accurately and keep the personal highlight", async () => {
    const day = "2026-12-24", engineId = require("../functions/lib/replay-engine.js").currentEngine().id;
    await page.clock.setFixedTime(Date.parse(day + "T21:00:00Z"));
    await page.reload(); await page.waitForFunction(() => window.__stateReady);
    const times = await js(({ day, engineId }) => {
      window.DS = null;
      const players = Object.fromEntries(["you", "a", "b", "c"].map((uid, i) => [uid, {
        nick: uid, fromWeek: day, joinedAt: i + 1, bot: true, startLvl: 16, startLvlWeek: day,
        state: { week: day, cls: ["shaman", "warrior", "archer", "mage"][i] }
      }]));
      const config = { war: 1, clockWar: 1, startDate: day, planDay: addDays(day, 1), tz: "UTC", lockHour: 20, maxPlayers: 4,
        roster: { war: 1, week: day, ordered: true, uids: Object.keys(players) } };
      const battle = { ...fightDay({ players, config, battles: {} }, day, 0), war: 1, engineId };
      Object.assign(LIVE, { db: { ...sandboxDb({}).db, serverBattles: true }, uid: "you", config, configLoaded: true,
        players, playersLoaded: true, namesLoaded: true, stateLoaded: false, battles: { [day]: battle } });
      gameMode = "friends";
      players.you.state = { ...freshLiveState(liveClock()), ob: 0 };
      applyNicks(); liveChanged(); openReportFor(day);
      return battle.ultTimes;
    }, { day, engineId });
    const rival = Object.keys(times).find(pid => pid !== "you");
    if (!times.you || !rival) throw new Error("expected the Shaman and a rival to cast");
    const jump = async pid => {
      await tap(`#sheet [data-act="rult"][data-k="${pid}"]`);
      await page.waitForFunction(() => replay && !sheet && replay.playing, null, { timeout: 10000 });
      await js(({ pid, time }) => {
        const r = replay, ultTxt = document.getElementById("udult")?.textContent || "";
        if (r.stream || r.res.meta[followIdx()].pid !== pid || r.time < time || r.time > time + 2 ||
            Math.abs(replayVirtualTime(r.res, r.time) - r.vtime) > .001 ||
            (!ultTxt.includes("Recharging") && !ultTxt.includes(ultimateTimeLabel(time))))
          throw new Error("missed the selected ultimate");
        r.playing = false;
      }, { pid, time: times[pid] });
    };
    await jump("you");
    await js(() => {
      replay.time = replay.vtime = 1; updateReplayUI();
      if (!document.getElementById("udult")?.textContent.includes("Charging")) throw new Error("rewind leaked a cast");
      const clips = buildReel(replay.res).filter(c => c.h.kind === "ult" && c.h.pid === "you");
      if (clips.length !== 1) throw new Error("missing or repeated personal cast");
    });
    await tap('#rbar [data-act="rreport"]');
    await jump("you");
    await tap('#rbar [data-act="rexit"]');
    await tap(`#sheet [data-act="rinsp"][data-v="${rival}"]`);
    await jump(rival);
    await tap('#rbar [data-act="rexit"]');
  });
  await step("a friends battle takes over at lock, joins live and restores normal replays after the report", async () => {
    const day = "2026-12-24", lock = Date.parse(day + "T20:00:00Z"), startsAt = lock + 3000;
    const engineId = require("../functions/lib/replay-engine.js").currentEngine().id;
    await page.clock.setFixedTime(lock - 250);
    await page.reload(); await page.waitForFunction(() => window.__stateReady);
    const battle = await js(({ day, lock, engineId }) => {
      window.DS = null;
      localStorage.removeItem(seenKey());
      const players = Object.fromEntries(["you", "a", "b", "c"].map((uid, i) =>
        [uid, { nick: uid, fromWeek: day, joinedAt: i + 1, bot: i > 0, state: { week: day, cls: "warrior" } }]));
      const config = { war: 1, clockWar: 1, startDate: day, planDay: day, tz: "UTC", lockHour: 20, maxPlayers: 4,
        roster: { war: 1, week: day, ordered: true, uids: Object.keys(players) } };
      Object.assign(LIVE, { db: { ...sandboxDb({}).db, serverBattles: true,
        watchStreamViewers: (war, day, cb) => { window.__setViewers = cb; cb([{ uid: "a", at: Date.now() }, { uid: "b", at: Date.now() }]); return () => {}; },
        setStreamViewer: () => Promise.resolve(), clearStreamViewer: () => Promise.resolve() },
        uid: "you", config, configLoaded: true,
        players, playersLoaded: true, namesLoaded: true, stateLoaded: false, battles: {} });
      gameMode = "friends";
      players.you.state = { ...freshLiveState(liveClock()), ob: 0 };
      applyNicks(); sheet = { type: "menu" }; liveChanged();
      players.you.plans = { [day]: { ...mySnapshot(), targets: ["a"], sealed: true } };
      return { ...fightDay(LIVE, day, lock), engineId, war: config.war };
    }, { day, lock, engineId });
    if (!await page.locator('#sheet [data-v="settings"]').isVisible()) throw new Error("menu unavailable before lock");
    const endsAt = startsAt + Math.round(battle.duration * 1000);
    const checkLocked = async () => {
      const inStream = await js(() => !!replay?.stream);
      const controls = await page.locator(":is(button,input,select,[data-act]):visible").evaluateAll(els =>
        els.filter(el => !el.closest("#ud")).map(el => el.closest("#rbar") ? el.id : el.closest(".zoom") ? el.dataset.act : el.outerHTML).sort());
      const expected = inStream ? ["rauto", "stream-back", "stream-forward", "stream-jump", "stream-leave", "stream-play",
        "stream-seek", "stream-speed", "zall", "zhome", "zin", "zout"] : [];
      if (controls.join() !== expected.join()) throw new Error("unexpected live battle controls: " + controls.join());
      if (!await page.locator("body.battle-stream #stream-status").isVisible() ||
          await page.locator("#sheet:visible, #commands:visible").count() ||
          await js(() => !!sheet || mode === "plan")) throw new Error("planning sheet available during the live battle");
      if (inStream && !await page.locator("#ud:visible").count()) throw new Error("unit details panel missing during live battle");
      if (!inStream && await page.locator("#ud:visible, #udtip:visible").count()) throw new Error("unit details visible before playback");
    };
    // The deadline must interrupt the menu even before either server snapshot arrives.
    await page.clock.setFixedTime(lock);
    await page.locator("body.battle-stream").waitFor({ timeout: 3000 });
    await checkLocked();
    await js(stream => {
      Object.assign(LIVE.config, { battleStream: stream, planDay: addDays(stream.day, 1) });
      liveChanged();
    }, { day, war: 1, startsAt, endsAt });
    await checkLocked();
    // Already present at lock, so even delayed delivery should start live without a join prompt.
    const at = (time, limit = time, playing = true) => page.waitForFunction(({ time, limit, playing }) =>
      mode === "replay" && replay?.stream && replay.playing === playing && Math.abs(replay.vtime - time) < .001 &&
      Math.abs(Number(document.getElementById("stream-seek")?.max) - limit) < .001 &&
      (!playing || (replay.atLive && replay.speed === 1 && document.getElementById("stream-forward").disabled)),
      { time, limit, playing }, { timeout: 10000 });
    await page.clock.setFixedTime(startsAt + 8000);
    await js(doc => { LIVE.battles[LIVE.config.battleStream.day] = doc; liveChanged(); }, battle);
    await at(8);
    await checkLocked();
    if (!/2 others viewing/.test(await page.innerText("#stream-status")))
      throw new Error("live viewer count missing from stream status");
    const map = await page.locator("#map").boundingBox();
    if (!map) throw new Error("live battlefield missing");
    const zoom = action => tap('.zoom [data-act="' + action + '"]');
    const initialZoom = await js(() => cam.z);
    await zoom("zin");
    await page.waitForFunction(z => replay.auto && cam.z > z * 1.1, initialZoom, { timeout: 3000 });
    await zoom("zout");
    await page.waitForFunction(z => replay.auto && Math.abs(cam.z - z) < .01, initialZoom, { timeout: 3000 });
    await at(8);
    await page.keyboard.press("Escape");
    await page.goBack({ timeout: 3000 });
    await tap("#stream-play");
    await page.clock.setFixedTime(startsAt + 13000);
    await at(8, 13, false);
    await tap("#stream-jump");
    await at(13);
    await tap("#stream-play");
    await tap("#stream-back");
    await at(3, 13, false);
    // Camera gestures and unit selection should work on a paused frame without changing playback.
    await zoom("zall");
    await page.waitForFunction(() => !replay.auto && !camTarget && Math.abs(cam.z - minZoom()) < .001, null, { timeout: 3000 });
    const castle = await js(() => {
      const [r, q] = replay.res.meta.find(m => m.kind === "castle" && m.pid === replay.res.me).tile;
      return { x: ((q + .5) * ts - cam.x) * cam.z, y: ((r + .25) * ts - cam.y) * cam.z };
    });
    await page.locator("#map").click({ position: castle, timeout: 3000 });
    if (!await js(() => replay.sel != null && replay.res.meta[replay.sel]?.kind === "castle"))
      throw new Error("tapping castle did not select it in live battle unit inspector");
    await checkLocked();
    // Leaving the live battle returns to planning with a Watch live shortcut; rejoining shows the choice menu with Watch live, Watch replay, and Skip to scoreboard.
    await tap("#stream-leave");
    await page.waitForFunction(() => !LIVE.stream && mode === "plan", null, { timeout: 3000 });
    await tap('#hint [data-act="rejoinstream"]');
    await page.locator("#stream-live").waitFor({ timeout: 3000 });
    if (!await page.locator("#stream-beginning").isVisible() || !await page.locator("#stream-skip").isVisible())
      throw new Error("stream choice menu missing Watch replay or Skip to scoreboard");
    if (!/2 lords viewing now/.test(await page.innerText("#stream-viewers-menu")))
      throw new Error("viewer count missing from stream choice menu");
    await tap("#stream-skip");
    await page.waitForFunction(day => !LIVE.stream && sheet?.type === "report" && sheet.id === day, day, { timeout: 3000 });
    await tap('#paper header [data-act="close"]');
    await tap('#hint [data-act="rejoinstream"]');
    await page.locator("#stream-live").waitFor({ timeout: 3000 });
    await tap("#stream-live");
    await at(13);
    await tap("#stream-play");
    await tap("#stream-back");
    await at(3, 13, false);
    await zoom("zall");
    await page.waitForFunction(() => !replay.auto && !camTarget && Math.abs(cam.z - minZoom()) < .001, null, { timeout: 3000 });
    await page.locator("#map").evaluate(canvas => {
      const rect = canvas.getBoundingClientRect();
      const finger = (type, id, dx) => canvas.dispatchEvent(new PointerEvent("pointer" + type, {
        pointerType: "touch", pointerId: id, isPrimary: id === 1, clientX: rect.left + rect.width / 2 + dx, clientY: rect.top + rect.height / 2,
      }));
      finger("down", 1, -40); finger("down", 2, 40); finger("move", 2, 100); finger("up", 2, 100); finger("up", 1, -40);
    });
    if (!await js(() => !replay.auto && cam.z > minZoom() * 1.5)) throw new Error("pinch did not zoom the paused battlefield");
    await zoom("zhome");
    if (!await js(() => replay.auto && replay.camMode === "hero")) throw new Error("Home did not follow the hero");
    await tap("#rauto");
    if (!await js(() => replay.camLock === "keep" && replay.camMode === "base")) throw new Error("camera did not switch to the keep");
    const x = map.x + map.width / 2, y = map.y + map.height / 2, before = await js(() => cam.x);
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + 64, y, { steps: 5 }); await page.mouse.up();
    if (!await js(left => !replay.auto && !replay.camLock && cam.x < left, before) || !/Free/.test(await page.innerText("#rauto")))
      throw new Error("drag did not pan the camera in free view");
    await tap("#rauto");
    if (!await js(() => replay.auto && replay.camMode === "hero")) throw new Error("camera did not resume following the hero");
    await at(3, 13, false);
    await checkLocked();
    await page.locator("#stream-seek").fill("8");
    await at(8, 13, false);
    await tap("#stream-forward");
    await at(13, 13, false);
    // The handler must clamp seeks even if the slider's HTML limit is overridden.
    await page.locator("#stream-seek").evaluate(input => {
      input.max = "999"; input.value = "999";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await at(13, 13, false);
    await tap("#stream-back");
    await tap("#stream-play");
    await page.waitForFunction(() => replay.playing && replay.vtime > 3 && replay.vtime < 13, null, { timeout: 3000 });
    for (const speed of [2, 4, 1, 2, 4]) {
      await tap("#stream-speed");
      if (await js(() => replay.speed) !== speed) throw new Error("playback speed did not reach " + speed + "×");
    }
    // Catching up at 4× must return to real time at the live edge.
    await page.locator("#stream-seek").fill("12.5");
    await at(13);
    // Live viewers share a playback clock even while events advance in slow motion.
    await js(() => {
      const actual = replay.res, [pid, other] = actual.order;
      try {
        replay.res = LIVE.stream.ready.res = { ...actual, hl: [{ kind: "betray", bmode: "hero", pid, other, t: 12 }] };
        tickReplay(lastMs);
        if (!replay.atLive || Math.abs(replay.vtime - 13) > .001 || Math.abs(replay.time - 12.65) > .001)
          throw new Error("live playback skipped slow motion or fell behind the shared clock");
      } finally { replay.res = LIVE.stream.ready.res = actual; tickReplay(lastMs); }
    });
    // A fast phone must stay on the server clock and cannot open results early.
    await js(() => { LIVE.db.serverNow = () => Date.now() - 60000; });
    await page.clock.setFixedTime(startsAt + 74000);
    await at(14);
    await checkLocked();
    // A suspended tab must catch up without another listener update.
    await page.clock.setFixedTime(endsAt + 60000 - 1000);
    await at(battle.duration - 1);
    await checkLocked();
    await page.clock.setFixedTime(endsAt + 60000);
    await page.waitForFunction(day => !document.body.classList.contains("battle-stream") && !replay &&
      mode === "plan" && sheet?.type === "report" && sheet.id === day, day, { timeout: 5000 });
    await tap('#sheet [data-act="rwatch"]');
    await page.locator("#rplay").waitFor({ timeout: 10000 });
    if (!await page.locator("#rscrub").isVisible() || !await js(() => replay && !replay.stream))
      throw new Error("normal replay controls did not return after the battle");
  });
  await step("no script errors anywhere", async () => { if (errors.length) throw new Error(errors.length + " errors: " + errors.slice(0, 3).join(" ; ")); });

  console.log(`\n[${name} walkthrough]\n` + results.map(([s, t]) => `${s === "ok" ? "  ✓" : "  ✗"} ${t}`).join("\n"));
  if (results.some(r => r[0] !== "ok")) failed = true;
  await browser.close();
}
await new Promise(r => server.httpServer.close(r));
console.log(failed ? "\nWALKTHROUGH FAILED" : "\nWalkthrough passed in: " + engines.join(", "));
process.exit(failed ? 1 : 0);

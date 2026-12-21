# Daily Siege: Architecture & Technical Reference

This document maps the Daily Siege codebase, runtime data flows, determinism guarantees, Firebase backend, testing harness, and standard recipes for making changes. For current gameplay rules, see [`docs/game-rules.md`](./game-rules.md).

## 1. System Overview

Daily Siege is a zero-transpile, classic-script browser game paired with a Node-hosted Firebase backend:

- **Client runtime:** Plain HTML (`index.html`, `selftest.html`, `join.html`), CSS (`css/*.css`), and classic `<script>` files (`js/**/*.js`) sharing a single global scope. Vite (`vite.config.js`) serves the files during development, bundles CSS, copies static assets (`js`, `icons`, `items`, `guide`, `audio`, `app`, `manifest.webmanifest`, `title.jpg`, `test/golden/hashes.json`) into `dist/`, and builds `dist/sw.js` from `sw.src.js` with a SHA-256 content version hash.
- **Two game modes:**
  - **Practice mode:** Local single-player 7-day sandbox against bots, stored in `localStorage` under `lastbanner.v4` (`js/core/state.js`, `js/core/practice.js`).
  - **Friends mode:** Online 7-day asynchronous wars up to `MAX_LORDS` (12) seats, using Firebase Auth, Firestore, Cloud Functions, and Web Push (`js/net/backend-firebase.js`, `functions/`).
- **Shared battle engine:** Cloud Functions and practice battles run the shared simulation scripts. Friends-war replays load the copy the server used to score the battle.

## 2. Directory & Layer Map

| Path | Responsibility |
|---|---|
| `css/` | Stylesheets loaded in cascade order: `base.css` → `layout.css` → `sheets.css` → `components.css` → `screens.css` → `council.css`. Guarded against duplicate base selectors by `test/cssClash.test.mjs`. |
| `js/config/` | Pure game data & balance tables: `classes.js`, `units.js`, `mercs.js`, `orders.js`, `items.js`, `balance.js`, `spells.js`, `trees.js`, `seats.js`, `contracts.js`, `site.js` (VAPID public key). |
| `js/core/` | Shared primitives: `util.js` (`hash`, `hyp`, `mulberry`), `detmath.js` (`dsin`, `dcos`, `datan`, `datan2`, `dhypot`), `layout.js` (ring map, `seatLayout`, `mapSizeFor`, `zoneFor`), `practice.js`, `state.js` (`S`, `DAY`, `initState`, `save`), `player.js`. |
| `js/render/` | Canvas 2D rendering: `sprites.js`, `mercSprites.js`, `banners.js`, `walls.js`, `items.js`, `pixelfx.js`, `spells.js`, `map.js`, `crests.js`, `camera.js`, `frame.js` (`requestAnimationFrame` loop). |
| `js/sim/` | Deterministic battle simulation & planning logic: `bots.js`, `alliances.js`, `plans.js`, `heroTrees.js`, `battle.js` (`runBattle`), `hash.js` (`stableStringify`, `hashString`, `battleHash`, `replayHash`). |
| `js/replay/` | Replay playback & war presentation: `flow.js`, `draw.js`, `ultfx.js`, `inspector.js`, `controls.js`, `highlights.js`, `record.js`. |
| `js/net/` | Multiplayer state & sync: `players.js`, `clock.js`, `world.js` (pure `W` → battle plan adapter), `roster.js`, `battles.js`, `session.js`, `sandbox.js`, `diag.js`, `lobby.js`, `backend-firebase.js`. |
| `js/ui/` | DOM UI & interaction: `hud.js`, `icons.js`, `glyphs.js`, `share.js`, `help.js`, `guide.js`, `render.js`, `actions.js`, `input.js`, `plandock.js`, and modal sheets in `js/ui/sheets/` (`alerts.js`, `army.js`, `balance.js`, `camp.js`, `castle.js`, `council.js`, `garrison.js`, `heroTree.js`, `info.js`, `news.js`, `results.js`, `spin.js`, `today.js`, `warend.js`). |
| `js/audio/` | `music.js` (player) and `tracks.js` (track list for `audio/`). |
| `js/dev/` | `balanceLab.js` (in-app simulation lab), `goldenCases.js` (72 determinism test cases), `selftest.js` (runner for `selftest.html`). |
| `js/pwa.js`, `js/main.js` | Service worker registration/install prompt and app bootstrap. |
| `functions/` | Firebase Cloud Functions v2 (`index.js`, `region.js`, `lib/game.js`, `lib/clock.js`, `lib/resolve.js`, `lib/bots.js`, `lib/notify.js`, `lib/wars.js`). `functions/game/` is gitignored and populated by `npm run functions:sync`. |
| `test/` | Node test runner (`node --test`) specs and `test/golden/hashes.json`. |
| `emulator-tests/` | Firebase emulator integration and Playwright E2E tests (`rules.spec.mjs`, `wars.spec.mjs`, `e2e.spec.mjs`, `war.spec.mjs`). |
| `tools/` | Headless simulation loader (`load-sim.mjs`), golden runner/updater, Playwright walkthrough (`walkthrough.mjs`), browser self-test, guide screenshot generator (`guide-shots.mjs`), balance labs (`balance.mjs`, `hero-lab.mjs`, `item-lab.mjs`, `length-by-day.mjs`), and `vendor.mjs` / `sync-functions.mjs`. |

## 3. Frontend Boot, State, UI Loop & Actions

1. **Boot (`js/main.js`):** Scripts only declare functions and constants while loading. `js/main.js` runs last: calls `setupPractice()`, `initState()`, attaches `ResizeObserver` / `resize`, starts a 30s `renderTop` interval, sets `window.__mapReady = true`, frames the camera on `zoneCentre()`, calls `render()`, starts `requestAnimationFrame(loop)`, calls `connectLive()`, opens `"title"`, and calls `appBootDone()`.
2. **Rendering & Sheets (`js/ui/render.js`):**
   - `render(keepScroll)` toggles planning vs. replay chrome (`mode === "replay"`), updates castle track, top chips, hint, tray, plan dock, and modal sheet (`#sheet` / `#paper`), then persists via `save()`.
   - On entering planning with no open sheet (and outside onboarding `S.ob`), `render()` checks an ordered popup queue: unseen battle report → gift spin → alliance invitations → alliance disbanded notice → app tip (install/alerts) → What's New (`news.js`) → mercenary camp intro.
   - `heldSelect` defers `renderSheet()` while a user has an open `<select>` dropdown so 30s live updates do not collapse menus mid-selection.
3. **Actions (`js/ui/actions.js`):** Document-level event listeners dispatch clicks on `[data-act]` elements to the `A` handler map (`A.open`, `A.close`, `A.battle`, `A.gear`, `A.defend`, etc.).

## 4. Simulation & Cross-Engine Determinism

### Shared VM Execution (`functions/lib/game.js` & `tools/load-sim.mjs`)
Because the game uses classic scripts without ES module exports, both Node tests and Cloud Functions load the exact script list in `index.html` order inside an isolated `node:vm` context:
- `SIM_FILES` (20 files): `js/config/` (`classes`, `units`, `mercs`, `orders`, `items`, `balance`, `spells`, `trees`, `seats`, `contracts`, `bets`) → `js/core/` (`util`, `detmath`, `layout`, `player`) → `js/sim/` (`bots`, `alliances`, `heroTrees`, `battle`, `hash`).
- `WORLD_FILES` (2 files): `js/net/clock.js`, `js/net/world.js`.
- `loadGame(files, { strict: true })` replaces `Math.random`, `Date.now`, and `Date` with throwing proxies so tests prove the sim never touches non-deterministic APIs.

### World-to-Battle Adapter (`js/net/world.js`)
Every function in `js/net/world.js` takes a plain `W = { config, players, battles }` object with zero DOM or page-state dependencies. Both `functions/lib/resolve.js` (reading Firestore) and the browser client (reading `LIVE`) pass `W` through `js/net/world.js` to produce identical battle inputs (`plans`) and reconstruct hero levels (`wHeroState`), rosters (`wRoster`), standings (`wStandings`), and carried alliances (`wCarriedPairs`, `wActivePairs`).

### Fast vs. Full Battle Runs (`js/sim/battle.js`, `js/sim/hash.js`)
- `runBattle(plans, seed, opts)` accepts `opts.fast`:
  - **Server (`fast: true`):** Computes final standings, points, kill/damage telemetry, and progression without storing per-frame replay arrays.
  - **Client (`fast: false`):** Records unit/castle positions every `FRAME_DT` (0.2s), events, combat logs, and highlights for playback.
- `battleHash(res)` hashes `battleOutcome(res)` with `stableStringify` + `hashString` (two 32-bit FNV/cyrb mixes → 16-char hex). Fast and full runs must yield the exact same `battleHash`.
- `replayHash(res)` hashes `frames`, `events`, `logs`, `hl`, `wallMeta`, and `traps` to catch visual/replay drift.

### Replay snapshots

The resolver saves `engineId` beside `resultHash` on each battle, including missed days fought later.
`functions/lib/replay-engine.js` computes this ID from the simulation and world scripts in
`engine-files.json` order plus the replay worker entry point. Keep the script separator and line-ending
normalization stable. The executable contains no orders, battle results or account data.

A Hosting deploy replaces the previous file tree. `tools/replay-archive.mjs` reads each relevant
mainline revision using its own file list and worker, and emits one `assets/replays/<sha256>.js` per
distinct engine. Production builds require full Git history. Shallow checkouts only build the current
worker. Four battles fought before snapshots have been linked to their engines by the saved outcome
fingerprints. Day 1's official result includes the sudden-death placement correction in `2edc388`.
Days 2 through 4 use `1208442`, `9f76787` and `484cc99`. For the first three engines, the archive
builder records maximum HP changes alongside frames so the inspector can rewind health bars. This
leaves combat and the stored battle documents unchanged.

Workers stay out of the app's prefetch list. `js/net/replay-engine.js` checks the downloaded or cached
bytes against the requested ID before launching the worker. It uses the archived seed function and
checks the combat outcome before contract points or wager proceeds are added. Unpinned results without
a known recovery can play only if the installed engine matches the saved outcome. A failed download or
mismatch leaves the saved report available.

### Determinism Guardrails
- `test/sim.test.mjs` enforces that `js/sim/`, `js/config/`, and `js/core/util.js` never reference DOM/storage/timers/network/`Math.random`/`Date`, that all sim-reachable files avoid engine-dependent `Math.*` functions (`sin`, `cos`, `tan`, `atan`, `atan2`, `exp`, `log`, `pow`, `hypot`, `cbrt`, `**`, `.toLocale*`, `localeCompare`, `Intl`), and that `js/sim/battle.js` never references page globals (`CENTRE`, `DAY`, `CASTLE`, `zoneSet`, `RIVALS`, `LIVE`).
- `js/core/detmath.js` provides `dsin`, `dcos`, `datan`, `datan2`, and `dhypot` implemented strictly with `+`, `-`, `*`, `/`, `Math.sqrt`, `Math.round`, and `Math.abs` (which IEEE-754 / ECMAScript require to be exact across engines).
- `test/golden/hashes.json` holds 72 golden cases (`js/dev/goldenCases.js`) plus a `detmathDigest()`. `selftest.html` runs the same 72 cases in real mobile/desktop browsers; CI runs it across Chromium, Firefox, and WebKit (`tools/selftest-browsers.mjs`).

## 5. Firebase Backend, Security Rules & Cloud Functions

### Client Adapter (`js/net/backend-firebase.js`)
- Only activates outside Claude's built-in storage environment (`!window.claude?.use`).
- Uses compat Firebase SDKs (`app`, `auth`, `firestore`) vendored into `js/vendor/firebase/` on `npm install` (`tools/vendor.mjs`).
- Switches to demo/emulator mode when `?emulator=1` is passed on `localhost` / `127.0.0.1`.
- Disables friends mode on Firebase PR preview hostnames (`--[a-z0-9-]+.web.app`).
- Reconstructs each rival's `players/{uid}` view using only public profile fields plus orders revealed in finished `battles/{day}` documents; current-day rival orders never reach the client.

### Firestore Data Model & Security (`firestore.rules`)
- `config/app` — site `owner` and `hosts` allowlist (first signed-in user claims ownership).
- `users/{uid}` — user's own `games` list and active `gameId`.
- `invites/{code}` — maps invite codes (≥8 chars) to `gameId`.
- `games/{g}` — public game settings (`tz`, `lockHour`, `inviteCode`, `maxPlayers`, `war`, `lobby`, `lobbyEnds`). `serverFields()` (`planDay`, `nextLockAt`, `nextPlanDay`, `lockAfter`, `clockWar`, `startDate`, `resolvedAt`, `remindedFor`, `testSkew`, `hall`, `roster`, `skipDays`) are readable by clients but writable only by Admin SDK / Cloud Functions.
- `games/{g}/members/{uid}` — invite membership gate (optional `seat` field supports host `reassignSeat` for lost phones).
- `games/{g}/banned/{uid}` — removed/replaced UIDs blocked from rejoining.
- `games/{g}/players/{uid}` — public lord profile (`nick`, `real`, `banner`, `cls`, `sealedFor`, `allyReplies`, etc.; names lock once registration closes).
- `games/{g}/players/{uid}/private/state` — owner-only gold, army, gear, defences, and items.
- `games/{g}/players/{uid}/orders/{day}` — owner-only daily orders (`YYYY-MM-DD`); writes rejected once `request.time >= gm.nextLockAt` (except drafting `nextPlanDay` between `nextLockAt` and `lockAfter`).
- `games/{g}/battles/{day}` — server-written battle results (`day`, or `day~wN` from war 2+ so testing skips never collide with calendar dates).
- `games/{g}/reports/{id}` — client replay mismatch reports (`{day}_{uid}`), readable by host.

### Cloud Functions (`functions/index.js`, `functions/region.js`)
Global options: `region: "australia-southeast1"` (Sydney, required for Cloud Scheduler), `maxInstances: 2`, `memory: "512MiB"`, `timeoutSeconds: 120`. Firestore document trigger `keepGameClock` runs in `TRIGGER_REGION: "australia-southeast2"` (Melbourne, co-located with Firestore).

- **`keepGameClock`** (`onDocumentWritten` on `games/{gameId}`): computes server clock fields (`clockFor` in `functions/lib/clock.js`) and calls `lockRoster` once registration closes.
- **`resolveDueBattles`** (`onSchedule` `"every 5 minutes"`): calls `resolveAllDue` (`functions/lib/resolve.js`) to run due battles and send Web Push results, then `remindAll` (`functions/lib/notify.js`) to notify unsealed lords 1 hour before lock.
- **Host callables (`hostOnly`):** `resolveNow`, `testSkipDay` (gated on `TEST_MODE` in `js/config/balance.js`), `reassignSeat`, `setBots`, `endWarNow`, `deleteGame`.
- **Member callables:** `cleanBrokenWars`, `leaveGame`.

## 6. Testing, Balance Labs & CI/CD

- **`npm test`:** Runs `test/*.test.mjs` via `node --test`:
  - `syntax.test.mjs` — parses every `js/**/*.js` script.
  - `sim.test.mjs` — headless sim load, determinism, strict purity checks, `detmath` accuracy, `seatLayout`, `index.html` / `selftest.html` load-order sync, `stableStringify` / `hashString`.
  - `golden.test.mjs` — verifies all 72 cases in `test/golden/hashes.json` (outcome hashes, full-vs-fast parity, and replay hashes where recorded).
  - `invariants.test.mjs` — multi-seed bot war invariants (battle termination, bounds, trap/tower caps, sudden death ring containment & spacing, etc.).
  - Unit & rule tests: `bots.test.mjs`, `catapult.test.mjs`, `clock.test.mjs`, `contracts.test.mjs`, `cssClash.test.mjs`, `fairTies.test.mjs`, `groups.test.mjs`, `heroTrees.test.mjs`, `items.test.mjs`, `mercs.test.mjs`, `pickTargets.test.mjs`, `trees.test.mjs`, `world.test.mjs`.
- **`npm run lint`:** Lints tooling, tests, `functions/`, and `sw.src.js` (`js/**` is exempt until converted to ES modules).
- **Playwright suites:** `npm run walkthrough` (`tools/walkthrough.mjs`), `npm run selftest:browsers` (`tools/selftest-browsers.mjs`), `npm run guide-shots` (`tools/guide-shots.mjs`).
- **Firebase emulator suites:** `npm run test:rules`, `npm run test:wars`, `npm run test:e2e`, `npm run test:war`.
- **Balance labs:** `npm run balance` (`tools/balance.mjs`), `node tools/hero-lab.mjs [duels|wars]`, `node tools/item-lab.mjs`, `node tools/length-by-day.mjs`.
- **CI/CD (`.github/workflows/`):**
  - `ci.yml` runs `test` (lint + `npm test` + build), `browsers` (`selftest-browsers` on Chromium/Firefox/WebKit + `walkthrough`), and `firebase` (`test:rules`, `test:wars`, `test:e2e`, `test:war`) on PRs (skips `**.md`).
  - `preview.yml` deploys PR previews to Firebase Hosting (skips `**.md`).
  - `deploy.yml` runs on pushes to `main` (skips `**.md`), skips redundant tests when the pushed tree SHA matches a green PR CI run, then deploys Hosting, Firestore rules, and Cloud Functions to `daily-siege`.

## 7. Standard Change Recipes

### Adding a new classic JS file
1. Create the file under `js/...` with declarations only (no top-level side effects; startup lives in `js/main.js`).
2. Add `<script src="..."></script>` in dependency order to `index.html`.
3. If the simulation or `world.js` depends on it, also add it to `SIM_FILES` or `WORLD_FILES` in `functions/lib/engine-files.json`. Include simulation scripts in `selftest.html` in the same relative order. Run `npm run functions:sync` before emulator tests or deploys.
4. Run `npm test` (verifies `syntax.test.mjs` and `index.html` / `selftest.html` order sync).

### Changing battle rules, hero trees, items, units, or bots
1. Read `docs/game-rules.md` first. While the game is in testing, replace old rules directly without adding new `*_FROM` date gates.
2. Keep all sim/config/world code strictly deterministic (`detmath.js`, `mulberry`, no `**` or `Math.random` or `Date`).
3. Measure balance impact with `npm run balance`, `node tools/hero-lab.mjs`, `node tools/item-lab.mjs`, or `node tools/length-by-day.mjs`.
4. Add invariants in `test/invariants.test.mjs`, run `npm run golden:update` if battle outcomes intentionally changed, and verify `npm test && npm run lint`.
5. Update `docs/game-rules.md` and `js/ui/help.js`; if it is a major player-facing change, add an entry to `RELEASES` in `js/ui/sheets/news.js` and `PATCHES` in `js/ui/sheets/info.js`.

### Adding or modifying a UI sheet or screen
1. Register any new sheet type in `renderSheet()` (`js/ui/render.js`) and wire `[data-act]` buttons in `A` (`js/ui/actions.js`).
2. Add styles to the appropriate `css/*.css` file using unique class names (check `test/cssClash.test.mjs`).
3. Add or update assertions in `tools/walkthrough.mjs` and run `npm run build && npm run walkthrough`.
4. If the change alters a screen shown in `guide/*.webp`, run `npm run build && npm run guide-shots`.

### Changing Firestore schema or Cloud Functions
1. Preserve fog-of-war separation in `firestore.rules` and `js/net/backend-firebase.js` (`serverFields()`, `private/state`, `orders/{day}`).
2. Run `npm run functions:sync` and verify with `npm run lint`, `npm run test:rules`, `npm run test:wars`, `npm run test:e2e`, and `npm run test:war`.

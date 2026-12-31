# Daily Siege: Agent Instructions

Daily Siege is an asynchronous 7-day multiplayer siege game built with plain HTML, CSS, and classic JavaScript scripts, plus Firebase Auth, Firestore, and Cloud Functions.

## Game status: in testing, not live

The game is **not live yet**. It is still being tested, so there are no real players or wars to protect.

- **Do not date-gate new features or rule changes.** Add no new `*_FROM` date flags, version flags, or compatibility branches for old saves or replays unless the user explicitly asks for one. Change the rules directly and replace the old behaviour.
- **Clean up rollout date gates by default:** If a rollout `*_FROM` date gate is ever explicitly requested, treat removing the gate and its legacy branch a few days after activation as default behaviour (do not let expired rollout gates accumulate). Seasonal calendar events (such as `SANTA_EVENT_FROM`) are the only exception.
- Old saved battles, plans, and hero builds may break or be reset. Do not write migrations for them.
- Remove old gates and legacy paths when a change makes them redundant, rather than adding to them.

## How to talk to the user

The user rarely works at a computer. They work mostly from their phone, often in voice mode or with text-to-speech reading responses aloud. Keep replies short and easy to hear:

- Reply in plain, readable sentences. Avoid long code blocks, tables, diffs, file listings, raw logs, and heavy markdown, since they read badly aloud.
- Lead with a brief summary of what changed in plain language.
- State any actions required from the user clearly and separately.
- Ask questions one at a time where possible.
- Skip play-by-play of how the work was done unless asked.
- Refer to files and code sparingly; describe what something does rather than reading out paths or symbols.

## Pull requests, merging, and deploys

GitHub Actions minutes are limited (2,000 a month on the free plan), and every push to `main` deploys to Firebase (`.github/workflows/deploy.yml`).

- **Do not open pull requests or merge on your own.** Commit and push to the working branch when asked to work on a change, then tell the user it is ready. Open a pull request or merge only when the user asks.
- When the user asks to merge: balance tweaks, minor features, bug fixes, and documentation can merge straight to `main`; major features, prototypes, and parallel experiments still need the user's go-ahead after the pull request preview is open. If unsure, treat as major and ask.
- Prefer one pull request with several related changes over many small ones, so tests and deploys run once. Every pull request gets a temporary preview link (`.github/workflows/preview.yml`) where the friends game is disabled.
- **Merge conflicts, rebases, and failing checks:** resolve them yourself without reporting every intermediate step; report the final outcome. If genuinely blocked, explain what is blocking it in one or two sentences and ask for help.
- **Always monitor pull requests automatically:** after opening or updating a pull request, watch its CI and Preview workflows until they finish without waiting for the user to ask. Report back automatically with the final pass/fail status and the live preview URL (and fix any failing checks yourself first).
- **Documentation-only changes (`.md` files) run no tests and no deploy.** CI, Preview, and Deploy all skip `**.md`. Do not run the test suite for markdown-only changes.
- **After merging non-doc PRs into `main`:** watch the Deploy workflow run for the merge commit (~3 minutes when tests are skipped because CI passed on the exact tree, ~10 minutes when tests rerun). Report whether it succeeded (and remind players to close and reopen the app to pick it up) or failed (name the failing job/step and why, and offer a fix), with a link to the run. Send a push notification if one is available.

## Rules reference, help text, regression checks, and release notes

- **`docs/game-rules.md` is the source of truth for how the game works now.** Read it before describing or changing a rule, and check the code when in doubt. Update `docs/game-rules.md` and any affected in-game help text in `js/ui/help.js` in the same PR as any rule or feature change.
- **Keep regression checks growing:** add a real behavioural test to `test/regression.test.mjs`, `test/invariants.test.mjs`, `tools/walkthrough.mjs`, or `emulator-tests/rules.spec.mjs` when a rule or feature lands. Pull request CI is path-aware so UI tweaks validate quickly, while the full cross-cutting deep audit (200-battle anomaly audit, 3-engine browser self-test, mobile layout/perf check, and 7-day emulator war) runs automatically in `.github/workflows/nightly.yml`.
- **Patch notes (`js/ui/sheets/news.js`, `js/ui/sheets/info.js`):** keep patch notes grouped, concise, and easy for players to read:
  - **Group related changes into a single entry with topic sub-headings:** instead of stacking separate `vX.Y.1`, `vX.Y.2`, `vX.Y.3` entries for follow-up tweaks to the same feature or unit (e.g. multiple siege-cart or betrayal iterations), update and consolidate them into one clean player-facing entry. When a release covers multiple areas or large chunks of content, use `sections: [["Sub-heading", [...]], ...]` in `PATCHES` to break it into scannable topic sections.
  - **Skip minor/internal tweaks:** do not clutter patch notes with trivial polish, internal refactors, or micro-fixes that players don't need to read about.
  - **Large changes** (`size: "large"`): add/update an entry at the top of `RELEASES` in `js/ui/sheets/news.js` (triggers the What's New popup on next login; `id`, `size: "large"`, `title`, `sub`, and 2 to 4 short `[headline, one sentence]` items with no emoji) AND a matching grouped entry at the top of `PATCHES` in `js/ui/sheets/info.js`.
  - **Small changes** (`size: "small"`): add/update a single grouped entry at the top of `PATCHES` in `js/ui/sheets/info.js` — do **not** add to `RELEASES` so small changes appear in the changelog without triggering a login popup.

## Technical guardrails

- **Classic scripts and load order:** `js/**` are classic `<script>` files sharing one global scope (no ES modules in the browser yet; `eslint.config.js` ignores `js/**`). Load order in `index.html`, `selftest.html`, and `functions/lib/game.js` (`SIM_FILES`, `WORLD_FILES`) must stay aligned (`test/sim.test.mjs` and `test/syntax.test.mjs` enforce this). Files must only declare symbols; startup runs in `js/main.js`.
- **Shared server simulation:** Cloud Functions execute the repo's scripts inside a Node `vm` (`functions/lib/game.js`). In the repo they load directly from `js/`; deploys and emulators copy them into `functions/game/` via `npm run functions:sync`. Never edit `functions/game/` directly.
- **Strict cross-engine determinism:** Anything reachable from `js/sim/`, `js/config/`, `js/core/util.js`, `js/core/detmath.js`, or `js/net/world.js` must NEVER touch the DOM, storage, timers, network, `Date`, `Math.random`, `.toLocale*`, `localeCompare`, `Intl`, `**`, or `Math.sin/cos/tan/asin/acos/atan/atan2/sinh/cosh/tanh/asinh/acosh/atanh/exp/expm1/log/log2/log10/log1p/pow/hypot/cbrt`. Use `dsin`, `dcos`, `datan2`, `dhypot`/`hyp` from `js/core/detmath.js` / `js/core/util.js` and `mulberry` seeded RNG. `js/sim/battle.js` must never read page globals (`CENTRE`, `DAY`, `CASTLE`, `zoneSet`, `RIVALS`, `LIVE`).
- **Golden determinism hashes:** `test/golden/hashes.json` stores hashes of 72 fixed battles (`js/dev/goldenCases.js`). `npm test` fails if any battle diverges or if `fast: true` and `fast: false` disagree. Run `npm run golden:update` when a change is meant to alter battle outcomes.
- **CSS style clashes:** Do not reuse an existing top-level `.class` base rule for a new UI component; `test/cssClash.test.mjs` fails on unapproved duplicate base selectors across `css/*.css`.
- **Firestore fog of war:** Never expose orders, gold, army, or items in public `games/{g}/players/{uid}`. Keep secret state in `private/state`, orders in `orders/{day}` (owner-only until lock), server-written results in `battles/{day}` (or `day~wN` from war 2+), and `serverFields()` server-only (`firestore.rules`).

## Commands and project docs

- `npm run dev` — local Vite dev server (`http://localhost:5173`)
- `npm run check` — fast iteration check (`npm run lint` + `npm run test:fast`: syntax, CSS clashes, clock, campaign, mercs, catapult, and behavioural regression suite, ~4s). Use this while iterating on UI/CSS/quick edits.
- `npm run test:fast` — fast unit, syntax, CSS clash, and regression checks (~4s)
- `npm test` — full suite: syntax, sim purity, determinism, 72 golden hashes, invariants, contracts, regression, performance budgets, and CSS clash checks. On Windows, run `node --test test/*.test.mjs` directly instead of `npm.cmd test` (the npm batch wrapper can hang after tests finish), and run targeted test files (e.g. `node --test test/syntax.test.mjs test/cssClash.test.mjs`) while iterating.
- `npm run audit` — on-demand 200-battle parallel Monte Carlo anomaly audit (also runs automatically in `.github/workflows/nightly.yml`, never blocks PRs)
- `npm run lint` — ESLint on tooling, tests, functions, and `sw.src.js`
- `npm run build` — build `dist/` and generate `dist/sw.js`
- `npm run golden:update` — regenerate `test/golden/hashes.json` after intentional sim changes
- `npm run walkthrough` — Playwright bot walkthrough of practice mode (build first; set `PW_EXECUTABLE` for a local browser)
- `npm run balance`, `node tools/hero-lab.mjs [duels|wars]`, `node tools/item-lab.mjs`, `node tools/length-by-day.mjs` — headless balance labs
- `npm run guide-shots` — regenerate `guide/*.webp` screenshots (build first)
- `npm run functions:sync`, `npm run emulators`, `npm run test:rules`, `npm run test:wars`, `npm run test:e2e`, `npm run test:war` — Firebase local testing
- Key docs: `docs/architecture.md` (architecture and change recipes), `docs/game-rules.md` (current rules), `docs/gameplay-backlog.md` (backlog and non-goals), `docs/hero-skill-trees.md` (original skill-tree spec), `OPERATIONS.md` (host runbook), `README.md` (repo overview).

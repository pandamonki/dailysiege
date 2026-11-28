---
name: ui-and-release-check
description: >-
  Use this skill when adding or modifying Daily Siege UI sheets, screens, CSS,
  canvas rendering, guide screenshots, or Firebase/Cloud Functions backend code.
  Covers script load order, CSS clash checks, Playwright walkthroughs, and
  emulator tests.
---

# UI, Backend & Release Check Workflow

Follow these steps when editing UI sheets, CSS, scripts, or Firebase backend code in Daily Siege.

## Steps

1. **UI sheets, actions, and CSS (`js/ui/`, `css/`)**
   - Keep `js/**` files as classic scripts with declarations only (startup stays in `js/main.js`). If adding a new script, register it in `index.html` in dependency order.
   - Register any new modal sheet in `renderSheet()` (`js/ui/render.js`) and action handlers in `A` (`js/ui/actions.js`).
   - Respect `heldSelect` (do not break open dropdown protection) and the popup priority order in `render()` (`js/ui/render.js`).
   - Place styles in the proper `css/` cascade file (`base.css` → `layout.css` → `sheets.css` → `components.css` → `screens.css` → `council.css`) and use unique class names so `test/cssClash.test.mjs` stays green.

2. **Browser walkthrough and guide screenshots**
   - When adding a screen or player-facing UI flow, add a step to `tools/walkthrough.mjs`.
   - Verify UI changes in a real browser:
     `npm run build && npm run walkthrough`
   - If a screen shown in `guide/*.webp` changed (invitations, betrayal, mercenary camp, contracts, replay, battle report), regenerate the guide images:
     `npm run build && npm run guide-shots`

3. **Firebase rules and Cloud Functions (`firestore.rules`, `functions/`, `js/net/`)**
   - Keep `js/net/world.js` free of DOM, clock, and page state, and keep `firestore.rules` fog-of-war boundaries intact (`private/state`, `orders/{day}`, `serverFields()`).
   - Never edit `functions/game/` directly; sync shared game scripts with `npm run functions:sync`.
   - Run the emulator test suites relevant to your change (requires Java):
     - `npm run test:rules` (Firestore security rules)
     - `npm run test:wars` (server war lifecycle: end, delete, leave)
     - `npm run test:e2e` (multi-account browser registration and sealing)
     - `npm run test:war` (full 7-day server war + browser replay hash match)

4. **Final checks**
   - Run `npm test && npm run lint`.
   - For major player-facing features, update `docs/game-rules.md`, `js/ui/help.js`, `RELEASES` in `js/ui/sheets/news.js`, and `PATCHES` in `js/ui/sheets/info.js`.

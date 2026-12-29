---
name: ux-review
description: >-
  Use this skill to run a comprehensive multi-browser, multi-device UI and UX
  review of Daily Siege: click through all menus, sheets, tabs, buttons, HUD
  states, and battle replay flows across Chromium, Firefox, and WebKit on
  compact phone, standard phone, phone landscape, tablet, and desktop; capture
  and visually inspect screenshots; detect layout collisions, clipping, small
  touch targets, and console/asset errors; and audit in-game copy against
  docs/game-rules.md and live config values.
---

# Daily Siege UI & UX Review

Run a structured, visual and automated UI/UX audit across all browser engines and device form factors before major releases or after UI/CSS/copy changes.

## Step 1: Build the Production Bundle

Always test the built production bundle in `dist/` (not just the dev server) so bundled CSS, asset URLs, and script load order match what players receive:

- On Windows PowerShell (where `npm.ps1` / `npx.ps1` may be blocked by execution policy), run:
  `node ./node_modules/vite/bin/vite.js build`
- On macOS/Linux:
  `npm run build`

## Step 2: Verify Available Playwright Browsers

Check which Playwright engines are installed (`chromium`, `firefox`, `webkit`):

```powershell
node -e "import('playwright').then(async pw => { for (const name of ['chromium','firefox','webkit']) { try { const b = await pw[name].launch(); console.log(name, 'OK:', b.version()); await b.close(); } catch(e) { console.log(name, 'MISSING:', e.message.split('\n')[0]); } } })"
```

## Step 3: Multi-Browser & Multi-Device Matrix

Test against all responsive CSS breakpoints in `css/*.css` (`≤360px`, `375–390px`, `max-height: 479px`, `≥600px`, desktop):

1. **Compact Phone**: `360 × 640` (`dpr: 2`, touch) — Chromium, WebKit
2. **Standard Phone Portrait**: `390 × 844` (`dpr: 3`, touch) — Chromium, Firefox, WebKit
3. **Phone Landscape (Portrait-Only Lock)**: `844 × 390` (`dpr: 2`, touch) — Chromium, WebKit (verify the `#rotate-lock` portrait-only overlay covers the screen cleanly; landscape gameplay is not supported on phones)
4. **Tablet Portrait**: `768 × 1024` (`dpr: 2`, touch) — Chromium, WebKit
5. **Desktop**: `1280 × 800` (`dpr: 2`, mouse) — Chromium, Firefox, WebKit

## Step 4: Full Click-Through & Automated Checks

Serve `dist/` on a local ephemeral port and run a Playwright audit script (stored in the conversation scratch directory so the repo stays clean) that clicks through every screen, menu, tab, and HUD state:

1. **Title & Global Menus**: Title splash, Title menu, Patch notes, Settings, Help & feedback, How to play guide, Practice setup.
2. **Planning HUD & Map**: Top ribbon chips (Day, Gold, Bounties, Leaderboard, In-game Menu), Daily Noticeboard (`#twistbtn`), Action rail (Shop Tiers 1–4, Tavern Betting & Mercenaries), Reset plan modal.
3. **Base, Army, Hero, Orders & Allies**:
   - Base: Castle/Keep, Defences, Armoury, Coat of Arms/Banner.
   - Army: Recruit, Upgrades, Deploy.
   - Hero: Abilities/Skill Tree, Items, Stats, Spell book.
   - Orders: Strategy, Combat, Contracts, Rituals.
   - Allies: Diplomacy, Board, War Alliances.
4. **Map Plan Dock (`#pdock`)**: Hero, Castle, Soldier/Captain, Rival castle, Trap/Tower/Wall.
5. **Seal & Battle Flow**: Seal Your Orders review, Rehearse battle → Pre-battle curtain → Battle Replay HUD (`#rbar`, `#ud`, `#ctrack`, `#rgold`) → Battle Results / Recap.
6. **Popups & Fixtures**: What's New, Feedback board (with mocked `DS.feedback`), Install/Alerts (`apptip`), and Host/Admin/War-End fixtures when modified.

On **every state**, automatically verify:
- Zero `pageerror`, zero `console.error`, zero local HTTP `>= 400`, zero broken `<img>` (`naturalWidth === 0`).
- Zero horizontal overflow (`scrollWidth > clientWidth + 2`) on `documentElement`, `#paper`, `.body`, `header`, `.tabs`, `.decision-footer`, and visible `<button>` labels.
- Zero pairwise HUD overlaps (`#chips`, `#arail`, `.zoom`, `#resetplanbtn`, `#tray`, `#pdock`, `#commands`, `#rbar`, `#ud`, `#ctrack`, `#rgold`).
- Mobile touch target sizes (flag interactive buttons `< 30px` on touch viewports).
- Wait for sheet animations or dismiss startup popups cleanly via `[data-act="close"]` so `newsDue()` / `mercDue()` do not re-open sheets mid-run.

## Step 5: Copy & Rules Accuracy Audit

Cross-check all player-facing text in `js/ui/help.js`, `js/ui/guide.js`, `js/ui/hud.js`, and `js/ui/sheets/*.js` against `docs/game-rules.md` and live constants in `js/config/balance.js`, `js/config/items.js`, `js/config/units.js`, `js/config/mercs.js`, `js/config/contracts.js`, and `js/config/bets.js`.

Specifically check for:
- Hardcoded gold costs, refund rates, slot caps, wave unlock rules, item stat bonuses, duration timers, and pluralization (`+1 pt` vs `+2 pts`).
- Day-specific labels (e.g., `"Day 1"` text appearing on later days).
- Deprecated mechanics still mentioned in help or guide text (e.g., manual ultimate arming, buying waves, shared field/reserve slots).

## Step 6: Visual Inspection & Prioritized Report

Never rely solely on automated checks — visually inspect captured screenshots across compact phone, standard phone, landscape phone, tablet, and desktop to catch subtle truncation, badge collisions, below-the-fold descriptions, and visual hierarchy issues.

Deliver a prioritized report with embedded screenshots and concrete recommended changes:
- **P0 — Critical Bugs & Layout Collisions** (unusable or overlapping controls, crashes)
- **P1 — Clipping, Truncation & Outdated Copy** (cut-off labels, wrong numbers/rules)
- **P2 — Touch Targets & UX/Visual Polish** (hierarchy, spacing, ergonomics)

Wait for user approval before applying fixes unless asked to fix immediately.

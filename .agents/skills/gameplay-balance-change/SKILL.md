---
name: gameplay-balance-change
description: >-
  Use this skill when modifying Daily Siege gameplay rules, hero skill trees,
  items, units, mercenaries, zones, orders, alliances, or bot AI. Covers
  determinism constraints, balance labs, golden hash updates, invariants, and
  documentation updates.
---

# Gameplay & Balance Change Workflow

Follow these steps whenever changing simulation rules, balance numbers, hero trees, items, units, or bots in Daily Siege.

## Steps

1. **Check current rules and testing status**
   - Read `docs/game-rules.md` for the current rules and `AGENTS.md` / `CLAUDE.md` for workspace rules.
   - While the game is in testing, replace old rules directly. Do **not** introduce new `*_FROM` date gates or legacy compatibility branches; remove obsolete gates when touching related code.

2. **Edit config and simulation safely**
   - Balance numbers and definitions live in `js/config/` (`balance.js`, `classes.js`, `units.js`, `mercs.js`, `orders.js`, `items.js`, `spells.js`, `trees.js`, `contracts.js`).
   - Simulation logic lives in `js/sim/` (`battle.js`, `heroTrees.js`, `alliances.js`, `plans.js`, `bots.js`, `hash.js`).
   - **Determinism rules (strictly enforced by `test/sim.test.mjs`):**
     - Never use `Math.random`, `Date`, `performance`, `window`, `document`, `localStorage`, timers, or network APIs.
     - Never use `**` or `Math.sin`, `Math.cos`, `Math.tan`, `Math.atan`, `Math.atan2`, `Math.exp`, `Math.log`, `Math.pow`, `Math.hypot`, `Math.cbrt`, `.toLocale*`, `localeCompare`, or `Intl`. Use `dsin`, `dcos`, `datan2`, `dhypot`/`hyp` from `js/core/detmath.js` / `js/core/util.js` and `mulberry` seeded RNG.
     - Never read page globals (`CENTRE`, `DAY`, `CASTLE`, `zoneSet`, `RIVALS`, `LIVE`) inside `js/sim/battle.js`.

3. **Run balance check & labs when tuning numbers**
   - Follow the `balance-check` skill (`.agents/skills/balance-check/SKILL.md`) to red-team your change like a min-maxing player across all 5 heroes and Days 1–7 (checking for exploits, broken synergies, and over/under-performing options).
   - `npm run balance` (`tools/balance.mjs`) — 8, 10, and 12-lord win rates and battle lengths.
   - `node tools/hero-lab.mjs duels` and `node tools/hero-lab.mjs wars` — hero class balance across levels and army styles.
   - `node tools/item-lab.mjs` — paired item impact per 100 gold.
   - `node tools/comp-lab.mjs` — equal-gold army compositions, support heroes, auras, and mercenaries.
   - `node tools/length-by-day.mjs` — 7-day war progression and battle lengths.

4. **Update invariants and golden hashes**
   - Add or update rule invariant checks in `test/invariants.test.mjs`.
   - If the change intentionally alters battle outcomes, regenerate golden hashes:
     `npm run golden:update`
   - Commit the updated `test/golden/hashes.json` alongside your code changes.

5. **Verify tests and lint**
   - Run `npm test && npm run lint`.
   - Confirm `fast: true` and `fast: false` runs match and all 72 golden cases plus all invariant and unit tests pass.

6. **Update documentation and player-facing notes**
   - Update `docs/game-rules.md` and any matching help text in `js/ui/help.js`.
   - For major player-facing changes only (not small balance tweaks or fixes), add a release note at the top of `RELEASES` in `js/ui/sheets/news.js` (no emoji) and 1–3 short lines to `PATCHES` in `js/ui/sheets/info.js`.

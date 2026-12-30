// Tavern betting: rank-based wagers on Day Winner and First Knocked Out.
// Pure deterministic config and settlement shared by client and server.

const BET_STEP = 25, BET_MAX = 200, BET_FIRSTOUT_MAX_ODDS = 2.5;
const BOUNTY_BOARD_STEP = 50, BOUNTY_BOARD_MIN = 50, BOUNTY_BOARD_MAX = 500;
const BOUNTY_ODDS_STEP_GOLD = 50, BOUNTY_ODDS_DROP = 0.1, BOUNTY_FIRSTOUT_MIN_ODDS = 1.1;
const BET_MARKETS = {
  winner:   { name: "Day Winner",        short: "Wins the day",      note: "Back a lord to finish 1st today (pays on 1st place only)." },
  firstout: { name: "First Knocked Out", short: "First knocked out", note: "Back a lord to be the first whose castle falls (or first eliminated in Sudden Death). You can't bet on yourself." },
};
const BET_MARKET_KEYS = ["winner", "firstout"];

// Odds multiplier from leaderboard rank (1 = top, n = bottom), adjusted for any active player bounty on the target's castle.
// Top 3 favourites in either market pay 1.4x, 1.5x, 1.6x; 4th pays 2.0x; underdogs scale smoothly up to 4.0x (capped at 2.5x for firstout).
// An active castle bounty lowers First Knocked Out odds by 0.1x per 50g (floored at 1.1x) since bountied castles draw gang-targeting.
function betOdds(rank, n, market, bounty = 0) {
  let base;
  if (!rank || !n || n <= 1) base = 2.5; // Day 1: no ranks yet, even odds
  else {
    const r = Math.max(1, Math.min(n, Math.round(rank)));
    const favRank = market === "firstout" ? (n - r + 1) : r;
    if (favRank === 1) base = 1.4;
    else if (favRank === 2) base = 1.5;
    else if (favRank === 3) base = 1.6;
    else {
      const frac = n > 4 ? (favRank - 4) / (n - 4) : 0;
      const raw = Math.round((2.0 + 2.0 * frac) * 5) / 5;
      base = market === "firstout" ? Math.min(BET_FIRSTOUT_MAX_ODDS, raw) : raw;
    }
  }
  const bGold = Math.max(0, Math.floor(+bounty || 0));
  if (market === "firstout" && bGold >= BOUNTY_ODDS_STEP_GOLD) {
    const drop = Math.floor(bGold / BOUNTY_ODDS_STEP_GOLD) * BOUNTY_ODDS_DROP;
    return Math.max(BOUNTY_FIRSTOUT_MIN_ODDS, Math.round((base - drop) * 10) / 10);
  }
  return base;
}

function cleanBountyMap(raw, validIds) {
  const out = {}, ok = validIds && validIds.length ? new Set(validIds) : null;
  if (!raw || typeof raw !== "object") return out;
  Object.entries(raw).forEach(([pid, g]) => {
    if (ok && !ok.has(pid)) return;
    const n = Math.floor(+g || 0);
    if (n > 0) out[pid] = n;
  });
  return out;
}

// Resolve active castle bounties after a battle and combine uncollected bounties with pending bounties for the next planning phase.
function settlePlayerBounties(res, activeBounties, pendingBounties) {
  const active = cleanBountyMap(activeBounties), pending = cleanBountyMap(pendingBounties);
  const claimed = [], carry = {}, nextActive = {}, nextAdded = {};
  const stats = (res && res.stats) || {}, results = (res && res.results) || [];
  const fellSet = new Set(results.filter(r => r.fellAt != null).map(r => r.pid));
  const claimedByTarget = {};
  ((res && res.bountiesClaimed) || []).forEach(c => { if (c && c.target && c.by) claimedByTarget[c.target] = c.by; });
  Object.entries(active).forEach(([target, gold]) => {
    const st = stats[target] || {};
    const killer = claimedByTarget[target] || (st.fellTo && st.fellTo !== target ? st.fellTo : null);
    if (fellSet.has(target) && killer) {
      claimed.push({ target, by: killer, gold });
    } else {
      // Castle survived (or fell without a hostile killer): carry forward and accumulate into the next planning phase
      carry[target] = (carry[target] || 0) + gold;
      nextActive[target] = (nextActive[target] || 0) + gold;
    }
  });
  Object.entries(pending).forEach(([target, gold]) => {
    nextAdded[target] = (nextAdded[target] || 0) + gold;
    nextActive[target] = (nextActive[target] || 0) + gold;
  });
  return { claimed, carry, nextActive, nextAdded };
}

const betPayout = (stake, odds) => Math.round((+stake || 0) * (+odds || 0));
const betOddsLabel = odds => (+odds).toFixed(1) + "×";

function cleanBets(bets, pid, validIds, dayKey, finalDay = false) {
  const out = {};
  if (finalDay || !bets || typeof bets !== "object") return out;
  const ok = new Set(validIds || []);
  for (const m of BET_MARKET_KEYS) {
    const b = bets[m];
    if (!b || typeof b !== "object") continue;
    if (dayKey != null && b.day !== dayKey) continue;
    const target = String(b.pid || "");
    if (!target || (ok.size && !ok.has(target))) continue;
    if (m === "firstout" && target === pid) continue; // cannot bet on yourself to be knocked out first
    const gold = Math.min(BET_MAX, Math.floor((+b.gold || 0) / BET_STEP) * BET_STEP);
    if (gold < BET_STEP) continue;
    out[m] = { pid: target, gold, day: b.day };
  }
  return out;
}

// Which lord(s) won the day (1st place only — shared team wins do not pay out on 2nd/3rd place allies)
function betWinningPids(res) {
  if (!res || !Array.isArray(res.results)) return [];
  return res.results.filter(r => r.place === 1).map(r => r.pid);
}

// Which lord(s) were knocked out first (earliest castle fall; if none fell, last place)
function betFirstOutPids(res) {
  if (!res || !Array.isArray(res.results) || !res.results.length) return [];
  const fell = res.results.filter(r => r.fellAt != null);
  if (fell.length) {
    const minT = fell.reduce((m, r) => Math.min(m, r.fellAt), Infinity);
    return fell.filter(r => Math.abs(r.fellAt - minT) < 0.001).map(r => r.pid);
  }
  const maxPlace = res.results.reduce((m, r) => Math.max(m, r.place || 0), 0);
  return res.results.filter(r => r.place === maxPlace).map(r => r.pid);
}

// Build public wager list before/during replay (no outcome yet)
function publicBetsList(betsByPid, ranks, order, dayKey, playerBounties) {
  const n = (order || []).length, out = [], pb = playerBounties || {};
  (order || []).forEach(bettor => {
    const b = cleanBets(betsByPid && betsByPid[bettor], bettor, order, dayKey);
    for (const market of BET_MARKET_KEYS) {
      if (!b[market]) continue;
      const target = b[market].pid, stake = b[market].gold;
      const odds = betOdds(ranks && ranks[target], n, market, pb[target] || 0);
      out.push({ bettor, market, target, stake, odds, payout: betPayout(stake, odds) });
    }
  });
  return out;
}

// Settle all wagers against a finished battle result.
// Returns { wagers: [{ bettor, market, target, stake, odds, payout, won }], delta: { [pid]: netGold } }
function settleBets(res, betsByPid, ranks, order, dayKey, playerBounties) {
  const winners = new Set(betWinningPids(res));
  const firstOut = new Set(betFirstOutPids(res));
  const wagers = publicBetsList(betsByPid, ranks, order, dayKey, playerBounties);
  const delta = {};
  wagers.forEach(w => {
    const won = w.market === "winner" ? winners.has(w.target) : firstOut.has(w.target);
    w.won = won;
    delta[w.bettor] = (delta[w.bettor] || 0) + (won ? w.payout : 0) - w.stake;
  });
  return { wagers, delta };
}

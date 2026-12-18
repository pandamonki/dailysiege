// Tavern betting: pari-mutuel wagers on Day Winner and First Knocked Out.
// Winners split the losing pot proportionally to their stake (zero gold inflation).
// Pure deterministic config and settlement shared by client and server.

const BET_STEP = 25;
const BET_MARKETS = {
  winner:   { name: "Day Winner",        short: "Wins the day",      note: "Back a lord to finish 1st today. Winners split the losing pot!" },
  firstout: { name: "First Knocked Out", short: "First knocked out", note: "Back a lord to be the first whose castle falls (or first eliminated in Sudden Death). You can't bet on yourself." },
};
const BET_MARKET_KEYS = ["winner", "firstout"];

// Display odds helper (used for reference/legacy views; actual settlement is pari-mutuel)
function betOdds(rank, n, market) {
  if (!rank || !n || n <= 1) return 2.0;
  const r = Math.max(1, Math.min(n, Math.round(rank)));
  const favRank = market === "firstout" ? (n - r + 1) : r;
  if (favRank === 1) return 1.4;
  if (favRank === 2) return 1.5;
  if (favRank === 3) return 1.6;
  const frac = n > 4 ? (favRank - 4) / (n - 4) : 0;
  return Math.round((1.8 + 1.7 * frac) * 5) / 5;
}

const betPayout = (stake, odds) => Math.round((+stake || 0) * (+odds || 0));
const betOddsLabel = odds => (+odds).toFixed(1) + "×";

function cleanBets(bets, pid, validIds, dayKey) {
  const out = {};
  if (!bets || typeof bets !== "object") return out;
  const ok = new Set(validIds || []);
  for (const m of BET_MARKET_KEYS) {
    const b = bets[m];
    if (!b || typeof b !== "object") continue;
    if (dayKey && b.day && b.day !== dayKey) continue;
    const target = String(b.pid || "");
    if (!target || (ok.size && !ok.has(target))) continue;
    if (m === "firstout" && target === pid) continue; // cannot bet on yourself to be knocked out first
    const gold = Math.floor((+b.gold || 0) / BET_STEP) * BET_STEP;
    if (gold < BET_STEP) continue;
    out[m] = { pid: target, gold };
  }
  return out;
}

// Which lord(s) won the day (1st place, or winning alliance)
function betWinningPids(res) {
  if (!res || !Array.isArray(res.results)) return [];
  if (Array.isArray(res.teamWin) && res.teamWin.length) return res.teamWin.slice();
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
function publicBetsList(betsByPid, ranks, order) {
  const n = (order || []).length, out = [];
  (order || []).forEach(bettor => {
    const b = cleanBets(betsByPid && betsByPid[bettor], bettor, order);
    for (const market of BET_MARKET_KEYS) {
      if (!b[market]) continue;
      const target = b[market].pid, stake = b[market].gold;
      const odds = betOdds(ranks && ranks[target], n, market);
      out.push({ bettor, market, target, stake, odds, payout: betPayout(stake, odds) });
    }
  });
  return out;
}

// Settle all wagers against a finished battle result using pari-mutuel pooling per market.
// Winners receive their stake back plus their proportional share of the losing pot (zero gold inflation).
// If everyone who bet picked a winning target (losePool === 0), stakes are refunded (delta 0).
// Returns { wagers: [{ bettor, market, target, stake, odds, payout, won }], delta: { [pid]: netGold }, pools: { [market]: { total, win, lose } } }
function settleBets(res, betsByPid, ranks, order) {
  const winners = new Set(betWinningPids(res));
  const firstOut = new Set(betFirstOutPids(res));
  const wagers = publicBetsList(betsByPid, ranks, order);
  const delta = {}, pools = {};
  for (const market of BET_MARKET_KEYS) {
    const mw = wagers.filter(w => w.market === market);
    const total = mw.reduce((s, w) => s + w.stake, 0);
    let winPool = 0;
    mw.forEach(w => {
      w.won = market === "winner" ? winners.has(w.target) : firstOut.has(w.target);
      if (w.won) winPool += w.stake;
    });
    const losePool = total - winPool;
    pools[market] = { total, win: winPool, lose: losePool };
    mw.forEach(w => {
      if (w.won && winPool > 0) {
        const profit = losePool > 0 ? Math.floor(losePool * w.stake / winPool) : 0;
        w.payout = w.stake + profit;
        w.odds = w.stake > 0 ? Math.round((w.payout / w.stake) * 10) / 10 : 1;
      } else {
        w.payout = 0;
        w.odds = 0;
      }
      delta[w.bettor] = (delta[w.bettor] || 0) + w.payout - w.stake;
    });
  }
  return { wagers, delta, pools };
}

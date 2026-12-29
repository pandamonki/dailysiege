// Tavern: two tabs — Betting (rank-based wagers on Day Winner & First Knocked Out) and Mercenaries (sealed bids from Day 4).

const mercOpen = () => !!S && (isLive() ? liveClock().dayNo : DAY) >= MERC_DAY;
const mercDocOf = k => { if (isLive()) { const ck = liveClock(), b = LIVE.battles[addDays(ck.planDay, -k)]; return b && b.week === ck.week ? b : null; } const h = (S.mercHist || {})[DAY - k]; return h ? { mercs: h } : null; };
const mercWait = id => mercCool(id, null, mercDocOf);
const myBids = (state = S) => Object.entries(state.bids || {}).filter(([id, b]) => b.day === planDayKey() && MERCS[id]);
const bidsReserved = (state = S) => myBids(state).reduce((a, [, b]) => a + b.gold, 0);
const mercV2Now = () => (typeof isLive === "function" && isLive() ? mercV2For(liveClock().planDay) : true);
const mercDayNo = () => (isLive() ? liveClock().dayNo : DAY);
const mercToday = () => mercRoster(mercDayNo(), mercWait);
const mercSeenKey = () => (mercV2Now() ? "d" + planDayKey() : isLive() ? liveClock().week : "p");
const mercDue = () => !!S && !S.lobbyPrep && mercOpen() && !S.mercIntro && S.mercSeen !== mercSeenKey();
const mercDraft = k => { const d = sheet && sheet.bidDraft && sheet.bidDraft[k]; if (d != null) return d; const b = (S.bids || {})[k]; return b && b.day === planDayKey() ? b.gold : mercMin(k, mercV2Now()); };
function bidSummary() { const b = myBids(); return b.length ? b.map(([id, x]) => `${MERCS[id].name} ${x.gold}g`).join(", ") : ""; }
const mercSprites = m => Object.entries(m.units.reduce((a, t) => { a[t] = (a[t] || 0) + 1; return a; }, {})).map(([t, n]) => `<span class="munit"><img alt="" src="${spriteURL(t)}">${n > 1 ? "×" + n : ""}</span>`).join("");
const mercTotal = (m, k) => m.units.reduce((a, t) => a + UNITS[t][k], 0);

// ---- Tavern betting helpers ----
function myBets(state = S) {
  const today = planDayKey(), src = state?.bets || {}, out = {};
  for (const m of BET_MARKET_KEYS) {
    const b = src[m];
    if (b && b.day === today && b.pid && b.gold >= BET_STEP) out[m] = b;
  }
  return out;
}
function myBetsCount() { return Object.keys(myBets()).length; }
function betsReserved(state = S) { return Object.values(myBets(state)).reduce((a, b) => a + (b.gold || 0), 0); }
function betBoardData() {
  const rows = rankedRows();
  return rows.map(r => ({ ...r, n: rows.length }));
}
function betDraftStake(market) {
  const d = sheet && sheet.betStake && sheet.betStake[market];
  if (d != null && d >= BET_STEP) return d;
  const cur = myBets()[market];
  return cur ? cur.gold : BET_STEP;
}

function mercStatsHTML(m, id) {
  const cnt = m.units.reduce((a, t) => { a[t] = (a[t] || 0) + 1; return a; }, {});
  return `<div class="mstats">${Object.entries(cnt).map(([t, n]) => { const u = UNITS[t], sm = UNIT_SIM[t];
    const role = sm.rammer ? "Castles only" : sm.hunter ? "Hunts heroes" : sm.range > 2 ? `Ranged, ${sm.range} tiles` : "Melee";
    return `<div class="mst"><img alt="" src="${spriteURL(t)}"><div><b>${esc(u.name)}${n > 1 ? ` ×${n}` : ""}</b>
      <div class="stats">${IC.hp(u.hp)} ${IC.atk(u.atk)}<span class="muted">${esc(role)}${sm.regen ? " · heals itself" : ""}${sm.lifesteal ? " · drains life" : ""}</span></div>
      ${typeInfo(UNIT_TYPES[t], "m-" + id + "-" + t)}</div></div>`; }).join("")}</div>`;
}

function bettingTabHTML() {
  if (mercDayNo() >= 7) {
    return `<div class="note">Tavern betting is closed on the final day of the war — gold earned after Day 7 cannot be spent.</div>`;
  }
  const mkt = BET_MARKETS[sheet.bm] ? sheet.bm : "winner";
  const mInfo = BET_MARKETS[mkt];
  const rows = betBoardData(), n = rows.length;
  const active = myBets(), curBet = active[mkt] || null;
  const eligible = rows.filter(r => !(mkt === "firstout" && r.me));
  const pickId = (sheet.bpick && sheet.bpick[mkt] && eligible.some(r => r.id === sheet.bpick[mkt]))
    ? sheet.bpick[mkt]
    : (curBet && eligible.some(r => r.id === curBet.pid) ? curBet.pid : (eligible[0] && eligible[0].id));
  const picked = rows.find(r => r.id === pickId) || null;
  const stake = betDraftStake(mkt);
  const pickOdds = picked ? betOdds(picked.rank, n, mkt) : 2.5;
  const payout = betPayout(stake, pickOdds);
  const activeSummary = BET_MARKET_KEYS.filter(k => active[k]).map(k => {
    const b = active[k], r = rows.find(x => x.id === b.pid);
    const od = betOdds(r ? r.rank : 0, n, k);
    return `<div class="tv-slip"><span><b>${esc(BET_MARKETS[k].short)}:</b> ${esc(r ? r.name : "A lord")} · ${b.gold}g @ ${betOddsLabel(od)} → <b>${betPayout(b.gold, od)}g</b></span><button class="btn small" data-act="bclear" data-v="${k}" ${dis()}>Clear</button></div>`;
  }).join("");

  const list = rows.map(r => {
    const blocked = mkt === "firstout" && r.me;
    const od = betOdds(r.rank, n, mkt);
    const on = !blocked && r.id === pickId;
    const backed = curBet && curBet.pid === r.id;
    const hot = od >= 3.0;
    return `<button type="button" class="tv-row${on ? " on" : ""}${backed ? " backed" : ""}${blocked ? " blocked" : ""}" data-act="bpick" data-k="${mkt}" data-v="${esc(r.id)}" ${blocked ? "disabled" : ""}>
      <span class="tv-rk">${r.rank ? "#" + r.rank : "—"}</span>
      <img class="bmini" alt="" src="${bannerURL(r.banner, r.color, 40, 52)}">
      <span class="tv-who"><b>${esc(r.name)}${r.me && r.name !== "You" ? " (You)" : ""}</b><small>${blocked ? "Can't bet on yourself" : backed ? `Backed · ${curBet.gold}g` : r.rank ? `${r.pts} pts` : curDayNo() === 1 ? "Day 1 · even odds" : "Even odds · no points yet"}</small></span>
      <span class="tv-odds${hot ? " hot" : ""}">${betOddsLabel(od)}</span>
    </button>`;
  }).join("");

  const freeRoom = Math.min(BET_MAX, avail() + (curBet ? curBet.gold : 0));
  const canPlace = !S.locked && picked && stake >= BET_STEP && stake <= freeRoom;
  const sameAsCur = curBet && picked && curBet.pid === picked.id && curBet.gold === stake;

  const bar = picked ? abar(`
    <span class="stepper qty">
      <button class="btn small" data-act="bstep" data-k="${mkt}" data-v="-1" ${dis(stake <= BET_STEP)} aria-label="Bet 25 less">−</button>
      <b>${stake}g</b>
      <button class="btn small" data-act="bstep" data-k="${mkt}" data-v="1" ${dis(stake + BET_STEP > freeRoom)} aria-label="Bet 25 more">+</button>
    </span>
    <span class="tv-pay">Pays <b>${payout}g</b></span>
    ${sameAsCur
      ? `<button class="btn" data-act="bclear" data-v="${mkt}" ${dis()}>Cancel bet</button>`
      : `<button class="btn wax" data-act="bsubmit" data-k="${mkt}" data-v="${esc(picked.id)}" ${dis(!canPlace)}>${curBet ? "Update bet" : "Place bet"}</button>`}
  `) : "";

  return `
    <div class="tv-seg" role="tablist" aria-label="Betting market">
      <button type="button" role="tab" aria-selected="${mkt === "winner"}" class="${mkt === "winner" ? "on win" : ""}" data-act="bmkt" data-v="winner">${mkt === "winner" ? "✓ " : ""}Day Winner</button>
      <button type="button" role="tab" aria-selected="${mkt === "firstout"}" class="${mkt === "firstout" ? "on out" : ""}" data-act="bmkt" data-v="firstout">${mkt === "firstout" ? "✓ " : ""}First Knocked Out</button>
    </div>
    <p class="tv-mhint"><b>${esc(mInfo.name)}:</b> ${esc(mInfo.note)} Wager in ${BET_STEP}g steps (up to ${BET_MAX}g per market) — revealed publicly before battle.</p>
    ${activeSummary ? `<div class="sec tight"><h3>Your wagers today</h3>${activeSummary}</div>` : ""}
    <div class="tv-list">${list}</div>
    ${bar}`;
}

function mercsTabHTML() {
  if (!mercOpen()) {
    return `<div class="sec tv-empty">
      <h3>No mercenaries in town yet</h3>
      <p>The tavern tables are quiet for now. Once the fighting heats up on <b>Day ${MERC_DAY}</b>, sell-swords drawn by your battles and bloodshed will arrive in town and stay at the tavern, offering their services to the highest bidder.</p>
      <p class="muted">Currently Day ${mercDayNo()} of 7 · Place wagers on the <b>Betting</b> tab while you wait.</p>
    </div>`;
  }
  if (!mercV2Now()) return campSheetV1Body();
  const today = planDayKey(), R = mercToday(), pick = [R.head, ...R.tiles].includes(sheet.pick) ? sheet.pick : R.head, myBid = id => { const b = (S.bids || {})[id]; return b && b.day === today ? b.gold : 0; };
  const hm = MERCS[R.head], hb = myBid(R.head);
  const headCard = `<button class="mhead${pick === R.head ? " on" : ""}" data-act="mpick" data-v="${R.head}" aria-label="${esc(hm.name)}">
      <span class="mtag">New today</span><span class="mhimg">${mercSprites(hm)}</span>
      <span class="mhtx"><b>${esc(hm.name)}</b><small>${esc(hm.note)}</small><span class="mhst">${IC.hp(mercTotal(hm, "hp"))} ${IC.atk(mercTotal(hm, "atk"))} <small>${hm.units.length} fighter${hm.units.length > 1 ? "s" : ""}</small></span></span>
      <span class="mhpr"><i class="coin"></i>${hb || hm.min}${hb ? `<small class="st st-d">Your bid</small>` : ""}</span></button>`;
  const tiles = R.tiles.map(id => { const m = MERCS[id], w = mercWait(id); return tile("mpick", id, pick === id, spriteURL(m.units[0]), esc(m.name), { price: w ? null : myBid(id) || m.min, lk: !!w, tag: w ? ["r", `Back in ${w}d`] : myBid(id) ? ["d", `Your bid ${myBid(id)}g`] : null }); }).join("");
  const m = MERCS[pick], wait = mercWait(pick), mine = myBid(pick);
  const det = udet(esc(m.name), m.min, `<p>${esc(m.note)}</p>${mercStatsHTML(m, pick)}${wait ? `<p class="need">⏳ Resting after a battle: back in ${wait} day${wait > 1 ? "s" : ""}.</p>` : ""}`);
  const draft = mercDraft(pick), lo = mercMin(pick, true);
  const bidBar = wait ? "" : abar(`<span class="stepper qty"><button class="btn small" data-act="mstep" data-k="${pick}" data-v="-1" ${dis(draft <= lo)} aria-label="Max bid ${MERC_BID_STEP} less">−</button><b id="merc-amount">${draft}g</b><button class="btn small" data-act="mstep" data-k="${pick}" data-v="1" ${dis()} aria-label="Max bid ${MERC_BID_STEP} more">+</button></span>${mine && mine === draft ? `<button class="btn" data-act="mclear" data-k="${pick}" ${dis()} aria-describedby="merc-amount">Withdraw bid</button>` : `<button class="btn wax" data-act="msubmit" data-k="${pick}" ${dis()} aria-describedby="merc-amount">${mine ? "Change max bid" : "Set max bid"}</button>`}`);
  const bid = myBids()[0];
  return `
    <p class="note gold"><b>Mercenaries have arrived at the tavern!</b> Set your <b>max bid</b> (reserved upfront). In the auction you only pay ${MERC_BID_STEP}g above the next highest bidder (or the minimum if uncontested), and the rest is returned.</p>
    ${bid ? `<p class="muted">Your max bid: <b>${esc(MERCS[bid[0]].name)}, up to ${bid[1].gold}g</b></p>` : ""}
    ${headCard}<div class="ugrid shopg mtiles">${tiles}</div>${det}${bidBar}`;
}

function campSheetV1Body() {
  const today = planDayKey(), bids = myBids().length;
  const card = ([id, m]) => { const wait = mercWait(id), b = (S.bids || {})[id], mine = b && b.day === today ? b.gold : 0;
    return `<div class="mcard${wait ? " cool" : ""}"><div class="spread"><b>${esc(m.name)}</b><span class="chip"><i class="coin"></i> from ${mercMin(id, false)}</span></div>
      <p class="muted">${esc(m.note)}</p>
      <div class="mrow">${Object.entries(m.units.reduce((a, t) => { a[t] = (a[t] || 0) + 1; return a; }, {})).map(([t, n]) => `<span class="munit"><img alt="" src="${spriteURL(t)}">${n > 1 ? "×" + n : ""}</span>`).join("")}</div>
      ${wait ? `<p class="need">⏳ Recharging: back in ${wait} day${wait > 1 ? "s" : ""}.</p>`
        : `<div class="mrow"><span class="stepper"><button class="btn small" data-act="mbid" data-k="${id}" data-v="-1" ${dis(!mine)}>−</button><b>${mine ? mine + "g" : "No bid"}</b><button class="btn small" data-act="mbid" data-k="${id}" data-v="1" ${dis()} aria-label="${mine ? "Raise bid" : `Bid ${mercMin(id, false)}g`}">${mine ? "+" : "Bid"}</button></span>${mine ? `<button class="btn small" data-act="mclear" data-k="${id}" ${dis()}>Withdraw</button>` : ""}</div>`}</div>`; };
  return `<p class="note gold"><b>Drawn by your battles and bloodshed</b>, mercenaries are staying at the local tavern offering their services to the highest bidder.</p>
    <p class="muted">Bids are sealed. Highest bidder hires the band for tonight's battle. ${bids ? `You have <b>${bidsReserved()}g</b> set aside in bids.` : ""}</p>
    ${MERC_V1_IDS.map(id => [id, MERCS[id]]).map(card).join("")}`;
}

function campSheet() {
  const tab = sheet.tab === "mercs" || sheet.news ? "mercs" : "betting";
  const betsN = myBetsCount(), bidsN = mercOpen() ? myBids().length : 0;
  const tabs = `<div class="tabs">
    <button class="${tab === "betting" ? "on" : ""}" data-act="tvtab" data-v="betting">Betting${betsN ? ` (${betsN})` : ""}</button>
    <button class="${tab === "mercs" ? "on" : ""}" data-act="tvtab" data-v="mercs">Mercenaries${bidsN ? ` (${bidsN})` : ""}</button>
  </div>`;
  return `<header><img alt="" src="icons/ui/tavern.webp"><div><h2>Tavern</h2><div class="sub">Betting &amp; mercenaries</div></div><span class="gchip"><i class="coin"></i>${avail()}</span><button class="x" data-act="close" aria-label="Close">✕</button></header>
    <div class="fb-tabs">${tabs}</div>
    <div class="body">${tab === "mercs" ? mercsTabHTML() : bettingTabHTML()}</div>`;
}

// One-time announcement popup when Jared's Tavern opens (only marked seen when the user actually taps Visit or Close)
const TAVERN_OPEN_SEEN = "ds.jaredstavern.seen.v2";
function markTavernOpenSeen() { try { localStorage.setItem(TAVERN_OPEN_SEEN, "1"); } catch (e) {} }
function tavernOpenDue() {
  try {
    if (!S || S.lobbyPrep || (typeof inLobby === "function" && inLobby()) || (typeof noWarBoard === "function" && noWarBoard())) return false;
    if (typeof isLive === "function" && isLive() && !LIVE.stateLoaded) return false;
    return !localStorage.getItem(TAVERN_OPEN_SEEN);
  } catch (e) { return false; }
}
function tavernOpenSheet() {
  return head("icons/ui/tavern.webp", "Jared's Tavern is now open!", "Pull up a stool below the Shop") + `<div class="body tv-open-body">
    <div class="tv-open-hero">
      <img alt="Jared's Tavern" src="icons/ui/tavern.webp">
      <p><b>Jared's Tavern is now open!</b> Come have a drink, place some bets, and hire some questionable company (mercenaries arrive from Day ${MERC_DAY}).</p>
    </div>
    <div class="sec tight">
      <ul class="notes">
        <li><b>Betting:</b> Wager gold in 25g steps on who will win the day or be knocked out first. All wagers are revealed publicly before battle and paid out at the end.</li>
        <li><b>Mercenaries:</b> Sell-swords drawn by your battles and bloodshed stay at Jared's Tavern from Day ${MERC_DAY} onward.</li>
      </ul>
    </div>
    <div class="decision-footer">
      <button class="btn" data-act="close">Later</button>
      <button class="btn wax" data-act="opencamp">Visit Jared's Tavern</button>
    </div>
  </div>`;
}

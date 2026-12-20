// Leaderboard, battle report, title, guide, spell book, damage types

const typeLine = ([a, r]) => `${ATK_TYPES[a].name} attack · ${ARMOUR_TYPES[r]} armour`;
// the attack and armour line with an i button that opens what each is strong and weak against (key: unique on the sheet)
const mulPct = m => Math.round(m * 100) + "%";
function typeInfo(types, key) {
  const [a, r] = types, open = sheet && sheet.tinfo === key, arm = { light: "Light", medium: "Medium", heavy: "Heavy", fortified: "Castles", ...(balV5Now() ? { hero: "Heroes" } : {}) };
  const deals = Object.keys(arm).map(k => [arm[k], typeMultiplier(a, k)]), takes = Object.keys(ATK_TYPES).filter(k => k !== "pure" && (k !== "hero" || balV5Now())).map(k => [ATK_TYPES[k].name, typeMultiplier(k, r)]);
  const chip = ([n, m], good) => `<span class="tm ${m > 1.02 ? (good ? "g" : "b") : m < .98 ? (good ? "b" : "g") : "n"}">${esc(n)} <b>${mulPct(m)}</b></span>`;
  return `<div class="tinfo${open ? " open" : ""}"><button class="tline" data-act="tinfo" data-v="${key}" aria-expanded="${open}"><span>${esc(ATK_TYPES[a].name)} attack · ${esc(ARMOUR_TYPES[r])} armour</span><i class="ibtn" aria-hidden="true">i</i></button>
    ${open ? `<div class="tmx"><div><small>${esc(ATK_TYPES[a].name)} attack deals</small><div class="tms">${deals.map(x => chip(x, true)).join("")}</div><small class="muted">${esc(ATK_TYPES[a].note)}</small></div>
      <div><small>${esc(ARMOUR_TYPES[r])} armour takes</small><div class="tms">${takes.map(x => chip(x, false)).join("")}</div></div><small class="muted">Green is good for this unit, red is bad. 100% is normal damage.</small></div>` : ""}</div>`;
}
function typesHTML() {
  const cell = v => `<td class="tm ${v > 1.05 ? "up" : v < .95 ? "down" : ""}">${Math.round(v * 100)}%</td>`;
  const HT = c => heroTypes(c, balV5Now()), who = (k) => [...Object.keys(CLASS_TYPES).filter(c => HT(c)[1] === k).map(c => [c]).map(([c]) => CLASSES[c].name), ...Object.entries(UNIT_TYPES).filter(([, t]) => t[1] === k).map(([u]) => UNITS[u].name), ...(k === "fortified" ? ["Castles"] : [])].join(", ");
  const uses = (k) => [...Object.keys(CLASS_TYPES).filter(c => HT(c)[0] === k).map(c => [c]).map(([c]) => CLASSES[c].name), ...Object.entries(UNIT_TYPES).filter(([, t]) => t[0] === k).map(([u]) => UNITS[u].name), ...(k === "pierce" ? ["Castle towers"] : []), ...(k === "pure" ? ["Traps"] : [])].join(", ");
  return `<p class="muted">Every attack has a type and every body has an armour class. The table shows how much damage each attack type deals to each armour class. ${balV5Now() ? "Every hero wears Hero armour. Attacks use Hero damage unless a skill specifies another type. Apply the percentages below before individual armour and block." : "Heroes' abilities use their class's attack type."}</p>
  <div class="tbl"><table><thead><tr><th>Attack ↓ / Armour →</th>${Object.values(ARMOUR_TYPES).map(n => `<th>${n}</th>`).join("")}</tr></thead><tbody>
  ${Object.keys(TYPE_TABLE).map(k => `<tr><td>${ATK_TYPES[k].name}</td>${Object.keys(ARMOUR_TYPES).map(r => cell(typeMultiplier(k, r))).join("")}</tr>`).join("")}</tbody></table></div>
  <div class="sec"><h3>Who uses what</h3>${Object.keys(ATK_TYPES).map(k => `<p><b>${ATK_TYPES[k].name}:</b> ${uses(k) || "–"}. <span class="muted">${ATK_TYPES[k].note}</span></p>`).join("")}
  ${Object.keys(ARMOUR_TYPES).map(k => `<p><b>${ARMOUR_TYPES[k]} armour:</b> ${who(k)}.</p>`).join("")}</div>
  <div class="sec"><h3>Extra rule</h3><p>Heroes take ${Math.round((1 - HERO_GUARD) * 100)}% less damage from soldiers, so a crowd of bowmen can't melt a hero.</p></div>`;
}

// ----- leaderboard, battle report, guide, spell book -----
function boardRows(through = DAY - 1) { // [{id,name,color,banner,cls,lvl,pts,last}]
  if (!isLive()) {
    const pts = practiceBoard(through), last = (S.pHist || {})["day" + through];
    const ids = ["you", ...RIVALS.map(r => r.id)], botLvl = Math.min(heroMaxLvl(heroV3Now(), lvlV2Now()), pracLvl(DAY)); // the same levels the practice battle uses
    return ids.map(id => { const rv = RIVALS.find(r => r.id === id); return { id, me: id === "you", name: rv ? rv.name : "You", color: rv ? rv.color : MY_COLOR, banner: rv ? rv.banner : S.banner, cls: rv ? (seeArmies() ? rv.cls : null) : S.cls, lvl: rv ? botLvl : level(), pts: pts[id] || 0, last: last ? last.results.find(r => r.pid === id)?.points ?? null : null }; });
  }
  const ck = liveClock(), roster = rosterFor(ck.week), pts = standings(ck.week), lastKey = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === ck.week).sort().pop(), lb = lastKey && LIVE.battles[lastKey];
  return roster.map((p, i) => { const pl = latestPlan(p, ck.planDay, true), hs = heroState(p.uid, ck.week, ck.planDay), st = p.state && p.state.week === ck.week ? p.state : null, lr = lb && (lb.results || []).find(r => r.pid === p.uid);
    return { id: p.uid, me: p.uid === LIVE.uid, name: nameOf(p.uid), color: teamColour(p.uid), banner: bannerOfUid(p.uid) || (st && st.banner) || (pl && pl.banner), cls: (p.uid === LIVE.uid || ck.dayNo > 1) && st ? st.cls : null, lvl: hs.lvl, pts: pts[p.uid] || 0, last: lr ? lr.points : null }; });
}
// boardRows starts in seat order. Use the battle builder’s tie break for both the price and the payout.
function boardRanks(rows = boardRows()) {
  return rankMap(Object.fromEntries(rows.map(r => [r.id, r.pts])), rows.map(r => r.id));
}
function rankedRows(rows = boardRows()) {
  const ranks = boardRanks(rows);
  return rows.map(r => ({ ...r, rank: ranks[r.id] || 0 })).sort((a, b) => a.rank - b.rank);
}
let BOUNTY_CACHE = { k: null, m: {}, rk: {}, king: null, bronson: null, traitors: new Set() };
function weekTraitors() {
  const out = new Set();
  const live = typeof isLive === "function" && isLive();
  if (live && typeof LIVE === "object" && LIVE && LIVE.battles) {
    const ck = typeof liveClock === "function" ? liveClock() : null, wk = ck && ck.week;
    Object.values(LIVE.battles).forEach(b => {
      if (!b || (wk && b.week !== wk)) return;
      (b.betrayals || []).forEach(x => { if (x && x.pid) out.add(x.pid); });
      (b.results || []).forEach(r => { if (r && r.treachery) out.add(r.pid); });
    });
  } else if (typeof S === "object" && S) {
    Object.values(S.pHist || {}).forEach(b => {
      if (!b) return;
      (b.betrayals || []).forEach(x => { if (x && x.pid) out.add(x.pid); });
      (b.results || []).forEach(r => { if (r && r.treachery) out.add(r.pid); });
    });
    (S.allyLog || []).forEach(e => {
      if (e && e.by) Object.keys(e.by).forEach(pid => { if (e.by[pid]) out.add(pid); });
    });
  }
  if (typeof replay === "object" && replay && replay.res && replay.res.hl) {
    replay.res.hl.forEach(h => { if (h.kind === "betray" && h.pid && (replay.time == null || h.t <= replay.time)) out.add(h.pid); });
  }
  return out;
}
function bountyMap() { // gold on the heads of the top three: base + board position + hero level x 5 (also caches KING, BRONSON & TRAITOR badges)
  const hallLen = (typeof LIVE === "object" && LIVE && LIVE.config && Array.isArray(LIVE.config.hall)) ? LIVE.config.hall.length : 0;
  const gid = (typeof window !== "undefined" && window.DS && DS.gameId) || "";
  const gm = typeof gameMode !== "undefined" ? gameMode : "";
  const live = typeof isLive === "function" && isLive();
  const alLen = !live && typeof S === "object" && S && Array.isArray(S.allyLog) ? S.allyLog.length : 0;
  const rpKey = typeof replay === "object" && replay && replay.res ? (replay.res.hl || []).filter(h => h.kind === "betray" && (replay.time == null || h.t <= replay.time)).length : 0;
  const k = gm + "|" + gid + "|" + (live ? Object.keys(LIVE.battles).length : (typeof DAY !== "undefined" ? DAY : 0)) + "|" + (typeof RIVALS !== "undefined" ? RIVALS.length : 0) + "|" + hallLen + "|" + alLen + "|" + rpKey;
  if (BOUNTY_CACHE.k !== k) {
    const rows = rankedRows(), n = rows.length, m = {}, rk = {};
    const anyPts = rows.some(r => r.pts > 0);
    rows.forEach((r, i) => { if (i < 3 && anyPts) { m[r.id] = bountyGold(i + 1, r.lvl); rk[r.id] = i + 1; } });
    const bronson = n >= 2 && anyPts ? rows[n - 1].id : null;
    const king = live ? campaignKing() : null;
    const traitors = weekTraitors();
    BOUNTY_CACHE = { k, m, rk, king, bronson, traitors };
  }
  return BOUNTY_CACHE.m;
}
const bountyRank = id => { bountyMap(); return BOUNTY_CACHE.rk[id] || 0; }; // 1, 2 or 3 for the lords with a bounty (gold, silver, bronze crown), else 0
// Post-war continuation: 3 pts for 1st, 2 for 2nd, 1 for 3rd across wars (computed from LIVE.config.hall).
// Overall leader wears the KING badge; bottom of the current week's leaderboard wears the BRONSON tag (weekly only).
const WAR_PTS = [3, 2, 1];
function campaignStandings(hall) {
  const H = Array.isArray(hall) ? hall : ((typeof LIVE === "object" && LIVE && LIVE.config && LIVE.config.hall) || []);
  const by = {};
  H.forEach(h => {
    const w = h.war || 0;
    (h.top || []).slice(0, 3).forEach((t, i) => {
      if (!t || !t.pid) return;
      const e = by[t.pid] || (by[t.pid] = { pid: t.pid, name: t.name || "A lord", pts: 0, w1: 0, w2: 0, w3: 0, lastWin: 0, lastWar: 0 });
      e.pts += WAR_PTS[i] || 0;
      if (i === 0) { e.w1++; if (w >= e.lastWin) e.lastWin = w; }
      else if (i === 1) e.w2++;
      else if (i === 2) e.w3++;
      if (w >= e.lastWar) { e.lastWar = w; if (t.name) e.name = t.name; }
    });
  });
  return Object.values(by).sort((a, b) => b.pts - a.pts || b.w1 - a.w1 || b.w2 - a.w2 || b.lastWin - a.lastWin || b.lastWar - a.lastWar || (a.pid < b.pid ? -1 : 1));
}
function campaignKing(hall) {
  const rows = campaignStandings(hall);
  return rows.length && rows[0].pts > 0 ? rows[0].pid : null;
}
function weekBronson(rows) {
  const list = rankedRows(rows);
  if (list.length < 2 || !list.some(r => r.pts > 0)) return null;
  return list[list.length - 1].id;
}
function lordBadges(pid, opts) {
  const o = opts || {};
  const canCache = typeof gameMode !== "undefined" && typeof RIVALS !== "undefined";
  if (canCache) bountyMap();
  const live = typeof isLive === "function" && isLive();
  const king = !o.noKing && live && pid != null && pid === (canCache ? BOUNTY_CACHE.king : campaignKing());
  const bronson = !o.noBronson && pid != null && pid === (o.bronson !== undefined ? o.bronson : (canCache ? BOUNTY_CACHE.bronson : weekBronson()));
  const traitor = !o.noTraitor && pid != null && (o.traitors ? o.traitors.has(pid) : (canCache ? BOUNTY_CACHE.traitors.has(pid) : weekTraitors().has(pid)));
  return { king, bronson, traitor };
}
function lordTagsHTML(pid, opts) {
  const b = lordBadges(pid, opts);
  return (b.king ? `<span class="lordtag king" title="Overall leader across wars">KING</span>` : "")
    + (b.bronson ? `<span class="lordtag bronson" title="Bottom of this week's standings">BRONSON</span>` : "")
    + (b.traitor ? `<span class="lordtag traitor" title="Branded a traitor for the rest of this war">TRAITOR</span>` : "");
}
function boardSheet() {
  const rows = rankedRows(boardRows(DAY)), n = rows.length, low = Math.max(1, Math.round(n * .3));
  const anyPts = rows.some(r => r.pts > 0), bty = bountyMap();
  const me = rows.findIndex(r => r.me), catchUp = anyPts && isLive() && me > -1 ? catchUpGold(n, n - 1 - me) : 0, bron = weekBronson(rows);
  return head(null, "Leaderboard", `${isLive() ? "Week standings" : "Practice standings"} · day ${DAY} of 7`) + `<div class="body bdbody">
    <div class="bdhead"><span></span><span></span><span>Lord</span><span>Lv</span><span>Pts</span></div>
    ${rows.map((r, i) => `<div class="bd2${r.me ? " me" : ""}"><span class="ord">${i + 1}</span><img class="bmini" alt="" src="${bannerURL(r.banner, r.color, 48, 64)}"><span class="bdn"><b>${esc(r.name)}${lordTagsHTML(r.id, { bronson: bron })}</b>${r.cls ? `<small>${CLASSES[r.cls].name}</small>` : ""}${bty[r.id] ? `<i class="tag bty" title="Keep bounty (1/3rd for their hero)">♛ ${bty[r.id]}g</i>` : ""}${anyPts && i >= n - low && n > 3 ? `<i class="tag cat" title="Earns catch-up gold">◈</i>` : ""}</span><span class="lv">${r.lvl}</span><span class="pts">${r.pts}${r.last != null ? `<small>+${r.last}</small>` : ""}</span></div>`).join("")}
    <p class="muted bdfoot"><b class="bounty">♛</b> bounty · <b class="catch">◈</b> catch-up gold${catchUp ? ` (+${catchUp}g)` : ""}</p></div>`;
}
function latestBattleKey() { return Object.keys(LIVE.battles || {}).sort().pop() || null; }
const signedGold = g => (g >= 0 ? "+" : "") + g;
let LASTP = null, reportBack = null;
function reportData(id) {
  if (id === "practice") return LASTP;
  const b = LIVE.battles && LIVE.battles[id]; return b ? { id, day: b.day, results: b.results || [], gain: b.gain || {}, xp: b.xp || {}, gold: b.gold || {}, team: !!b.team, week: b.week, rapiers: b.rapiers, santaKill: b.santaKill || null, awards: b.awards || null, wagers: b.wagers || null, plans: (b.inputs && b.inputs.plans) || null } : null;
}
function wagersHTML(wagers, nm) {
  if (!Array.isArray(wagers) || !wagers.length) return "";
  const sorted = wagers.slice().sort((a, b) => Number(b.won) - Number(a.won) || (b.payout || 0) - (a.payout || 0));
  return `<div class="sec"><h3>Tavern payouts</h3><div class="tv-payouts">${sorted.map(w => {
    const mk = (typeof BET_MARKETS !== "undefined" && BET_MARKETS[w.market]) ? BET_MARKETS[w.market].short : w.market;
    return `<div class="tv-pitem ${w.won ? "won" : "lost"}"><span><b>${esc(nm(w.bettor))}</b> on <b>${esc(nm(w.target))}</b> <small class="muted">(${esc(mk)} · ${w.stake}g @ ${betOddsLabel(w.odds)})</small></span><span class="tv-res">${w.won ? `WON +${w.payout}g` : `−${w.stake}g`}</span></div>`;
  }).join("")}</div></div>`;
}
function awardsHTML(A, nm) {
  if (!A) return "";
  const rows = [["🏆", "MVP", A.mvp && A.mvp.pid, A.mvp && `${A.mvp.pts} points`], ["⚔", "Most Hero Kills", A.hkills && A.hkills.pid, A.hkills && `${A.hkills.n} hero kill${A.hkills.n === 1 ? "" : "s"}`], ["☠", "Most Unit Kills", A.ukills && A.ukills.pid, A.ukills && `${A.ukills.n} unit kill${A.ukills.n === 1 ? "" : "s"}`], ["🥉", "Bronze Spoils", A.spoils && A.spoils.pid, A.spoils && `${A.spoils.g}g looted`]];
  return `<div class="sec awards"><h3>Awards</h3>${rows.filter(r => r[2]).map(([g, t, pid, d]) => `<div class="award"><span class="ag">${g}</span><span><b>${t}</b><br><span class="muted">${esc(nm(pid))} · ${d}</span></span></div>`).join("")}</div>`;
}
function dayChips(id, d) {
  if (!isLive()) return "";
  const ks = Object.keys(LIVE.battles || {}).filter(k => LIVE.battles[k].week === d.week).sort(); if (ks.length < 2) return "";
  return `<div class="daychips one">${ks.map(k => `<button class="chip${k === id ? " on" : ""}" data-act="rday" data-v="${k}">Day ${LIVE.battles[k].day}</button>`).join("")}</div>`;
}
function weekHTML(d, me, nm) {
  if (!isLive() || !d.week) return "";
  const ids = rosterFor(d.week).map(p => p.uid), pts = standings(d.week), col = id => teamColour(id);
  const sorted = ids.sort((a, b) => (pts[b] || 0) - (pts[a] || 0));
  const bron = sorted.length >= 2 && sorted.some(id => (pts[id] || 0) > 0) ? sorted[sorted.length - 1] : null;
  return `<div class="sec"><h3>Week standings</h3>${sorted.map((id, i) => `<div class="wrow${id === me ? " me" : ""}"><span class="rk">${i + 1}</span>${crestMark(id, col(id))}<span class="rn"><b>${esc(nm(id))}${lordTagsHTML(id, { bronson: bron })}</b></span><span class="pts">${pts[id] || 0}<small>pts</small></span></div>`).join("")}</div>`;
}
function dayCurtainSheet(id) {
  id = id || (isLive() ? latestBattleKey() : null);
  const d = id && reportData(id);
  const day = d ? d.day : (id ? weekdayOf(id) : "");
  return head(null, day ? `Day ${day} battle` : "Battle results", "The battle has been fought") + `<div class="body">
    <p>${day ? `Day ${day} has been fought.` : "Today's battle has been fought."} Watch the replay unspoiled to see how it unfolds, or skip straight to the scoreboard.</p>
    <div class="row" style="flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px">
      <button class="btn wax" data-act="rwatch" data-v="${id}">▶ Watch the battle</button>
      <button class="btn wood" data-act="rreelm" data-v="${id}">Highlights</button>
      <button class="btn" data-act="dayrep" data-v="${id}">Skip to scoreboard</button>
    </div></div>`;
}
function firstBattleNote() {
  return "No battle has been fought yet. " + (autoStartOn() ? autoStartNote(LIVE.config) : "The first battle plays at " + lockLabel(LIVE.config) + ".");
}
function reportSheet(id) {
  id = id || (isLive() ? latestBattleKey() : (LASTP ? "practice" : null));
  const d = id && reportData(id);
  if (!d) return head(null, "Battle report", "Nothing yet") + `<div class="body"><p class="muted">${isLive() ? firstBattleNote() : "Fight a practice battle first (Orders → Seal Orders → Fight)."}</p></div>`;
  const me = isLive() ? LIVE.uid : "you", mine = d.results.find(r => r.pid === me), ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  const nm = pid => pid === me ? (isLive() ? MY_NAME : "You") : (isLive() ? nameOf(pid) : ((d.names && d.names[pid]) || (RIVALS.find(r => r.id === pid) || {}).name || "Someone"));
  if (sheet.insp && d.plans) return lordSheet(d, sheet.insp, nm);
  const sorted = d.results.slice().sort((a, b) => a.place - b.place || b.points - a.points), gain = d.gain[me] || 0;
  return head(null, `Day ${d.day} report`, d.team ? "Allies won the Daily Siege together" : "The battle has been fought") + `<div class="body">
    ${dayChips(id, d)}
    ${mine ? `<div class="rhead"><div class="rsum"><b>${mine.place === 1 ? (d.team ? "Victory, together" : "Victory") : ord(mine.place) + " of " + d.results.length}</b><span>${mine.points} pt${mine.points === 1 ? "" : "s"} · <i class="coin"></i> ${signedGold(d.gold[me] ?? mine.gold ?? 0)}g${gain ? ` · +${gain} lvl` : ""}</span></div>` : `<div class="rhead"><p class="muted">You weren't in this battle.</p>`}<div class="rbtns"><button class="btn wax" data-act="rwatch" data-v="${id}">Watch</button><button class="btn wood" data-act="rreelm" data-v="${id}">Highlights</button><button class="btn small wide" data-act="rshare" data-v="${id}">Share the day</button></div></div>
    ${boardHTML(d, sorted, me, nm)}
    ${weekHTML(d, me, nm)}
    ${wagersHTML(d.wagers, nm)}
    ${awardsHTML(d.awards, nm)}</div>`;
}
// the scoreboard: a card per lord (medal, colour, hero sprite, name, points, then chips for heroes killed / deaths / assists,
// soldiers killed, castles taken, damage, levels and gold). Each lord's build (skills, then items) opens under their card.
// Battles from 20 Nov also carry hero deaths, assists and damage.
function ptsParts(r) {
  if (!r) return [];
  const p = r.pts || null, out = [];
  const contract = (p && p.contract) || r.contract || 0;
  const betray = p ? (p.betray || 0) : (r.treachery ? r.treachery * TREACHERY_PTS : 0);
  const hill = (p && p.hill) || 0;
  const place = p && p.place != null ? p.place : Math.max(0, (r.points || 0) - contract - betray - hill);
  if (place) out.push(`+${place} placement`);
  if (contract) out.push(`+${contract} contract`);
  if (hill) out.push(`+${hill} king of hill`);
  if (betray) out.push(`+${betray} betrayal`);
  return out;
}
function ptsBreakHTML(r, cls = "pbreak") {
  const parts = ptsParts(r), tot = r ? (r.points || 0) : 0;
  if (!parts.length) return "";
  return `<div class="${cls}"><b>+${tot} pts:</b> ${parts.join(", ")}</div>`;
}
function boardHTML(d, sorted, me, nm) {
  const holders = new Set((d.plans || []).filter(p => (p.items || []).includes("rapier")).map(p => p.pid));
  (d.rapiers || []).forEach(r => holders.delete(r.from));
  (d.rapiers || []).forEach(r => holders.add(r.to));
  const ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"), num = v => v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v), has = sorted.some(r => r.dmg != null);
  const col = pid => isLive() ? teamColour(pid) : pid === "you" ? MY_COLOR : ((RIVALS.find(x => x.id === pid) || {}).color || "#b8322a");
  const open = sheet.rkit || {}, all = sorted.every(r => open[r.pid]);
  const card = r => { const medal = r.place <= 3 ? `<span class="rk-c r${r.place}">${ord(r.place)}${rankCrownSVG(r.place)}</span>` : ord(r.place), pl = d.plans && d.plans.find(p => p.pid === r.pid), kit = pl ? heroKit(pl) : [], ns = kit.filter(x => !x.item).length, ni = kit.length - ns;
    const chips = [r.deaths != null ? `⚔ Hero ${r.kills || 0}/${r.deaths}/${r.assists || 0}` : `⚔ Hero ${r.kills || 0}`, `☠ Units ${r.ukills || 0}`, `♜ ${r.castles || 0}`].concat(r.dmg != null ? [`💥 ${num(r.dmg)}`] : [], d.gain[r.pid] ? [`+${d.gain[r.pid]} lvl`] : [], d.gold[r.pid] != null ? [`<i class="coin"></i>${signedGold(d.gold[r.pid])}g`] : [], holders.has(r.pid) ? ["Rapier"] : [], d.santaKill && d.santaKill.pid === r.pid ? ["Santa"] : []);
    const tag = d.plans ? "button" : "div";
    return `<div class="rcard${open[r.pid] && kit.length ? " open" : ""}${r.pid === me ? " me" : ""}"><${tag}${d.plans ? ` data-act="rinsp" data-v="${r.pid}"` : ""} class="rrow hs${r.pid === me ? " me" : ""}${d.plans ? " tap" : ""}"><span class="rk">${medal}</span>${r.cls ? `<img class="rhero" alt="" src="${spriteURL("c-" + r.cls, col(r.pid))}">` : "<span></span>"}${crestMark(r.pid, col(r.pid), "bcrest", pl && pl.banner)}<span class="rn"><b>${esc(nm(r.pid))}${lordTagsHTML(r.pid)}</b></span><span class="pts">${r.points}<small>pts</small></span><span class="rc">${chips.map(c => `<em${c.includes('class="coin"') ? ' class="goldchip"' : ""}>${c}</em>`).join("")}</span>${ptsBreakHTML(r)}</${tag}>
      ${kit.length ? `<button class="kitbtn${open[r.pid] ? " on" : ""}" data-act="rkit" data-v="${r.pid}" aria-expanded="${!!open[r.pid]}">${open[r.pid] ? "▴" : "▾"} Build</button>` : ""}
      ${open[r.pid] && kit.length ? `<div class="kitwrap"><small class="muted">${ns} skill${ns === 1 ? "" : "s"} · ${ni} item${ni === 1 ? "" : "s"}</small>${heroKitTiles(pl, r.pid)}</div>` : ""}</div>`; };
  return `<div class="sec tight">${d.plans ? `<div class="rtools"><button class="btn small" data-act="rkit" data-v="*">${all ? "Hide all builds" : "Show all builds"}</button></div>` : ""}${sorted.map(card).join("")}
    <p class="muted legend">⚔ ${has ? "Hero K/D/A" : "Hero kills"} · ☠ Unit kills · ♜ Castles${has ? " · 💥 Damage" : ""}</p></div>`;
}
// a lord's hero kit in small tiles (skills learned, then items); tap one to read it underneath
function heroKit(pl) {
  if (!pl || !pl.cls) return [];
  const out = [];
  if (pl.tree) { const t = cleanTree(pl.tree); if (t.base) { const bn = BASE_NODE[pl.cls]; out.push({ k: "a3.0", img: spellURL(bn.ic, 32), name: bn.name, sub: `Base skill · rank ${t.base}/${BASE_MAX}`, desc: nodeDesc(pl.cls, 3, 0, t.base), ult: false }); } TREE_BKEY.forEach((bk, bi) => (t[bk] || []).forEach((rk, i) => { if (!rk) return; const n = TREES[pl.cls][bi].nodes[i]; out.push({ k: "a" + bi + "." + i, img: spellURL(n.ic, 32), name: n.name, sub: `${i === 5 ? "Ultimate" : "Skill"} · rank ${rk}/${TREE_MAX[i]}`, desc: nodeDesc(pl.cls, bi, i, rk), ult: i === 5 }); })); }
  else { const C = CLASSES[pl.cls], rk = pl.ranks || {}; [...C.abilities.map(a => [a.key, a.name, a.desc]), ["ult", C.ult.name, C.ult.desc]].forEach(([k, n, ds]) => { if (rk[k]) out.push({ k: "a" + k, img: spellURL(pl.cls + "_" + k, 32), name: n, sub: `Rank ${rk[k]}`, desc: ds, ult: k === "ult" }); }); }
  (pl.items || []).forEach(k => { if (ITEMS[k]) out.push({ k: "i" + k, img: itemURL(k), name: ITEMS[k].name, sub: "Item", desc: itemDesc(k), item: true }); });
  return out;
}
// A lord's net worth: the gold their plan has put into soldiers (with training), hero items, castle tiers, gear, traps, towers and walls
function planWorth(pl) {
  if (!pl) return 0; let g = 0; const pcs = pl.pieces || [];
  pcs.forEach(pc => { if (pc.kind === "unit" && UNITS[pc.type]) { if (pc.merc) { g += pc.bid || 0; return; } g += UNITS[pc.type].cost; }
    else if (pc.kind === "trap") g += pc.type === "tower" ? towerSpent(pc.tk && UNITS[pc.tk] ? pc.tk : "tower") : ((TRAPS[pc.type] || {}).cost || 0);
    else if (pc.kind === "wall") g += WALL_COST; });
  g += unitUpSpent(pl.unitUp);
  (pl.items || []).forEach(k => { if (ITEMS[k]) g += itemCost(k); });
  for (let t = 1; t < (pl.castleTier || 1); t++) g += (CASTLE_TIERS[t] || {}).cost || 0;
  Object.entries(pl.gear || {}).forEach(([k, n]) => { for (let i = 0; i < (n || 0); i++) g += ((GEAR[k] || [])[i] || {}).cost || 0; });
  return Math.round(g);
}
// damage dealt split three ways (battles from 20 Nov record it): to heroes, to castles, and the rest (soldiers, summons, walls)
const dmgSplit = r => r && r.dmg != null ? { all: r.dmg, hero: r.dmgH || 0, castle: r.dmgC || 0, unit: Math.max(0, r.dmg - (r.dmgH || 0) - (r.dmgC || 0)) } : null;
const kNum = v => v >= 10000 ? Math.round(v / 1000) + "k" : v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(Math.round(v));
function worthStatsHTML(worth, dm) {
  return `<div class="wstats"><div><span>💰 Net worth</span><b>${worth.toLocaleString()}g</b></div>${dm ? `<div><span>⚔ Hero damage</span><b>${kNum(dm.hero)}</b></div><div><span>🗡 Unit damage</span><b>${kNum(dm.unit)}</b></div><div><span>🏰 Castle damage</span><b>${kNum(dm.castle)}</b></div>` : ""}</div>`;
}
// a lord's soldiers, grouped by type and level, and their upgrades (castle tier, gear, towers, traps, walls)
function armyListHTML(pl) {
  const pips = (n, m) => `<span class="pips sm">${Array.from({ length: m }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("")}</span>`;
  const grp = {}; (pl.pieces || []).filter(pc => pc.kind === "unit" && UNITS[pc.type]).forEach(u => { grp[u.type] = (grp[u.type] || 0) + 1; });
  return Object.keys(grp).length ? Object.entries(grp).map(([t, n]) => `<div class="irow ab"><img alt="" src="${spriteURL(t)}"><span><b>${n > 1 ? n + " × " : ""}${UNITS[t].name}</b></span>${pips(unitUpTier(pl.unitUp, t), 2)}</div>`).join("") : `<p class="muted">No soldiers.</p>`;
}
function upgradesListHTML(pl) {
  const pips = (n, m) => `<span class="pips sm">${Array.from({ length: m }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("")}</span>`, gear = pl.gear || {}, pcs = pl.pieces || [];
  const towers = pcs.filter(pc => pc.kind === "trap" && pc.type === "tower").map(pc => UNITS[pc.tk] ? UNITS[pc.tk].name : TRAPS.tower.name), traps = pcs.filter(pc => pc.kind === "trap" && pc.type !== "tower").map(pc => (TRAPS[pc.type] || {}).name).filter(Boolean), walls = pcs.filter(pc => pc.kind === "wall").length;
  return `<div class="irow"><span>Castle</span><b>${esc(tierName(pl.castleTier || 1))}</b>${pips(pl.castleTier || 1, 3)}</div>`
    + GEAR_SLOTS.map(([k, l]) => `<div class="irow"><span>${l}</span><b>${gear[k] ? esc(GEAR[k][gear[k] - 1].name) : "None"}</b>${pips(gear[k] || 0, 3)}</div>`).join("")
    + `<div class="irow"><span>Towers</span><b>${towers.length ? towers.map(esc).join(", ") : "None"}</b></div><div class="irow"><span>Traps</span><b>${traps.length ? traps.map(esc).join(", ") : "None"}</b></div><div class="irow"><span>Walls</span><b>${walls}</b></div>`;
}
function heroKitTiles(pl, pid) {
  const kit = heroKit(pl); if (!kit.length) return "";
  const [tp, tk] = String(sheet.rtip || "").split("|"), open = tp === pid ? kit.find(x => x.k === tk) : null;
  const tiles = L => L.map(x => `<button class="kt${x.ult ? " ult" : ""}${x.item ? " it" : ""}${open === x ? " on" : ""}" data-act="rtip" data-v="${esc(pid + "|" + x.k)}" aria-label="${esc(x.name)}"><img alt="" src="${x.img}"></button>`).join("");
  return `<div class="kit">${tiles(kit.filter(x => !x.item))}</div>${kit.some(x => x.item) ? `<div class="kit">${tiles(kit.filter(x => x.item))}</div>` : ""}
    ${open ? `<div class="ktip"><img alt="" src="${open.img}"><div><b>${esc(open.name)}</b><small>${esc(open.sub)}</small><p>${esc(open.desc)}</p></div></div>` : ""}`;
}
function lordSheet(d, pid, nm) {
  const pl = d.plans.find(p => p.pid === pid), me = isLive() ? LIVE.uid : "you", C = CLASSES[pl.cls] || CLASSES.warrior, rk = pl.ranks || {}, gear = pl.gear || {}, def = pl.defences || {};
  const pips = (n, m) => `<span class="pips sm">${Array.from({ length: m }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("")}</span>`;
  const abil = [...C.abilities.map(a => [a.key, a.name, a.desc, 4]), ["ult", C.ult.name, C.ult.desc, 3]];
  const art = k => { const f = typeof ART_FILES !== "undefined" && ART_FILES[pl.cls + "_" + k]; return f ? `icons/${f}.webp` : ""; };
  const units = (pl.pieces || []).filter(pc => pc.kind === "unit"), walls = (pl.pieces || []).filter(pc => pc.kind === "wall").length, traps = (pl.pieces || []).filter(pc => pc.kind === "trap").length;
  const grp = {}; units.forEach(u => { grp[u.type] = (grp[u.type] || 0) + 1; });
  const gearRows = [["weapon", "Weapon"], ["armour", "Armour"], ["charm", "Charm"]].map(([k, l]) => `<div class="irow"><span>${l}</span><b>${gear[k] ? esc(GEAR[k][gear[k] - 1].name) : "None"}</b>${pips(gear[k] || 0, 3)}</div>`).join("")
    + [["walls", "Bastion"], ["tower", "Tower"]].map(([k, l]) => `<div class="irow"><span>${l}</span><b>${def[k] ? esc(DEFENCES[k][def[k] - 1].name) : "None"}</b>${pips(def[k] || 0, 2)}</div>`).join("");
  return head(`icons/ui/hero_${pl.cls}.webp`, nm(pid), `${C.name} · level ${pl.level} · ${tierName(pl.castleTier || 1)}`) + `<div class="body insp">
    <button class="btn small" data-act="rinspx">← Scoreboard</button>
    <div class="sec"><h3>This battle</h3>${worthStatsHTML(planWorth(pl), dmgSplit(d.results.find(r => r.pid === pid)))}</div>
    <div class="sec"><h3>Hero abilities</h3>${pl.tree ? heroKit(pl).filter(x => !x.item).map(x => `<div class="irow ab"><img alt="" src="${x.img}"><span><b>${esc(x.name)}</b><small class="muted">${esc(x.desc)}</small></span><small>${esc(x.sub)}</small></div>`).join("") || `<p class="muted">No skills learned.</p>` : abil.map(([k, n, ds, m]) => `<div class="irow ab">${art(k) ? `<img alt="" src="${art(k)}">` : ""}<span><b>${esc(n)}</b><small class="muted">${esc(ds)}</small></span>${pips(rk[k] || 0, m)}</div>`).join("")}${pl.tree ? "" : `<div class="irow ab"><span><b>Vigour</b><small class="muted">+2% health and damage per rank</small></span>${pips(rk.a4 || 0, 6)}</div>`}</div>
    <div class="sec"><h3>Items</h3>${(pl.items || []).length ? `<div class="islots tiny">${pl.items.map(k => ITEMS[k] ? `<div class="islot" title="${esc(ITEMS[k].name)}"><img alt="" src="${itemURL(k)}"><small>${esc(ITEMS[k].name)}</small></div>` : "").join("")}</div>` : `<p class="muted">No items.</p>`}</div>
    <div class="sec"><h3>Upgrades</h3>${pl.pieces && pl.pieces.some(pc => pc.kind === "trap") || !def.walls && !def.tower ? upgradesListHTML(pl) : gearRows}</div>
    <div class="sec"><h3>Army</h3>${Object.keys(grp).length ? Object.entries(grp).map(([t, n]) => `<div class="irow ab"><img alt="" src="${spriteURL(t)}"><span><b>${n > 1 ? n + " × " : ""}${UNITS[t] ? UNITS[t].name : t}</b></span>${pips(unitUpTier(pl.unitUp, t), 2)}</div>`).join("") : `<p class="muted">No soldiers.</p>`}<p class="muted">${walls} wall${walls === 1 ? "" : "s"} · ${traps} trap${traps === 1 ? "" : "s"} placed</p></div>
  </div>`;
}
// Use the same routes on the title and map. The first action follows the current membership.
function warEntry(title) {
  if (!LIVE.config) return window.DS && !DS.user ? ["Sign in", "Join or host a friends war"] : ["Join or create a war", "Use an invite or start a group"];
  const me = LIVE.players?.[LIVE.uid], war = "War " + (LIVE.config.war || 1);
  if (lobbyOpen(LIVE.config)) return [!me ? "Register for war" : me.pending ? "Finish registering" : "Muster Hall", war + " · Registration open"];
  const ck = liveClock(), roster = rosterFor(ck.week);
  if (roster.some(p => p.uid === LIVE.uid)) return [title || !isLive() ? "Continue war" : "Current war", title || !isLive() ? war + " · Day " + ck.dayNo + " of 7" : "Players, invites and war settings"];
  if (roster.some(p => LIVE.players[p.uid]?.bot)) return ["Take a bot seat", war + " · Review available castles"];
  return [me?.pending ? "Finish registering" : "Next war", me && !me.pending ? "Waiting for the next war" : "View seats and registration"];
}
function menuLink(title, act, v = "") {
  return `<button class="btn way-link" data-act="${act}" data-v="${v}">${esc(title)}</button>`;
}
function menuRoutes(title) {
  const [label, sub] = warEntry(title), admin = window.DS && DS.isAdmin?.();
  return `<div class="pop-list">
    ${title ? `<div class="war-summary">${esc(sub)}</div>` : ""}
    <button class="btn wax big" data-act="${title || !isLive() ? "playgo" : "open"}" data-v="game">${esc(label)}</button>
    <button class="btn wax big" data-act="open" data-v="wars">Your wars</button>
    <button class="btn wax big" data-act="open" data-v="settings">Settings</button>
    <button class="btn wax big" data-act="open" data-v="patch">Patch notes</button>
    <button class="btn wax big" data-act="open" data-v="support">Help &amp; feedback</button>
    ${admin ? '<button class="btn wax big" data-act="open" data-v="admin">Admin</button>' : ""}
  </div>`;
}
function supportSheet() {
  return head(null, "Help & feedback", "Learn the game or get support") + `<div class="body">
    <div class="way-list">
      ${menuLink("How to play", "open", "guide")}
      ${menuLink("Tutorial wizard", "wizard")}
      ${menuLink("Practice against bots", "testmenu")}
      ${menuLink("Feedback", "open", "feedback")}
    </div>
    <details class="sec" ${sheet.cleanup ? "open" : ""}><summary>Diagnostics and repair</summary>
      <div class="row"><button class="btn small" data-act="diagcopy">Copy diagnostics</button>
      ${window.DS && DS.user && !sheet.cleanup ? `<button class="btn small" data-act="reviewclean">Clean up broken wars</button>` : ""}</div>
      ${sheet.cleanup ? `<p>Remove dead entries and groups you host with no host membership and no battles. Wars with battles stay in your list.</p><div class="decision-footer"><button class="btn" data-act="reviewclean">Cancel</button><button class="btn wax" data-act="warclean" ${DS.busy ? "disabled" : ""}>Confirm cleanup</button></div>` : ""}
    </details></div>`;
}
function titleSheet() {
  const c = !!sheet.confirm;
  if (sheet.tab === "test") return head(null, "Practice", `Against bots · Day ${gameMode === "practice" ? DAY : practiceDay()} of 7`) + `<div class="body">
    <div class="menu3">
      <button class="btn wax big" data-act="testgo">Continue</button>
      <button class="btn wood big" data-act="pvstart">Preview first run</button>
      <button class="btn ${c ? "wax" : ""} small" data-act="newgame">${c ? "Tap again: restart practice" : "Restart practice from Day 1"}</button>
    </div>
    <div class="sec"><h3>Testing tools</h3><div class="row"><button class="btn small" data-act="testnext">Skip to the next day</button><button class="btn small" data-act="lab">Balance lab</button><button class="btn small" data-act="reset">Reset setup</button></div></div>
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
  if (sheet.tab === "menu") return `<div class="splash-art" role="img" aria-label="Daily Siege: castles and armies around a hill at sunset"></div>
    <div class="pop-wrap"><div class="pop-veil" data-act="titleback" aria-hidden="true"></div>
      <div class="pop-card" role="dialog" aria-label="Daily Siege menu">
        <div class="pop-head"><h2>Daily Siege</h2><button class="x" data-act="titleback" aria-label="Close">✕</button></div>
        ${menuRoutes(true)}
      </div>
    </div>`;
  const muted = typeof MUSIC !== "undefined" && MUSIC.get ? MUSIC.get().muted : false;
  return `<button type="button" class="splash-tap" data-act="titlemenu" aria-label="Tap to continue"><span class="splash-art" role="img" aria-label="Daily Siege: castles and armies around a hill at sunset"></span><span class="splash-cta"><b>Tap to continue</b></span></button><button type="button" class="splash-mute${muted ? " muted" : ""}" data-act="audiomute" aria-label="${muted ? "Unmute sound" : "Mute sound"}" title="${muted ? "Unmute sound" : "Mute sound"}">${soundIcon(muted)}</button>`;
}
function menuSheet() {
  const context = isLive() ? "War " + (LIVE.config.war || 1) + " · Day " + DAY + " of 7" : inLobby() ? "Registration open" : "Practice · Day " + DAY;
  return head(null, "Menu", context) + `<div class="body">${menuRoutes(false)}</div>`;
}
function settingsSheet() {
  const signedIn = window.DS && DS.user, st = alertState(), au = MUSIC.get();
  const alertLabel = { pending: "Removal pending", on: "On", ask: "Off", install: "Add to Home Screen first", blocked: "Blocked by device", off: "Unavailable here" };
  return head(null, "Settings", "Your account and this device") + `<div class="body way-settings">
    <div class="sec tight"><h3>Account</h3>
      ${signedIn ? `<div class="spread"><span>${esc(DS.accountLabel())}${DS.signingOut ? ' <small role="status">Signing out…</small>' : ""}</span><button class="btn small" data-act="dssignout" ${DS.signingOut ? "disabled" : ""}>Sign out</button></div>` : `<button class="btn wood" data-act="open" data-v="game">Sign in to play with friends</button>`}
    </div>
    <div class="sec tight sndbox"><h3>Sound</h3>
      <label class="sndrow"><span>Music</span><input id="mvol" type="range" min="0" max="100" step="5" value="${au.vol}" aria-label="Music volume"><b id="mvol-val">${au.vol}%</b></label>
      <div class="row"><button class="btn small" data-act="audiomute" aria-pressed="${au.muted}">${au.muted ? "Unmute all" : "Mute all"}</button><button class="btn small" aria-pressed="${au.sfx}" data-act="audiosfx">${au.sfx ? "Mute effects" : "Enable effects"}</button></div>
    </div>
    <div class="way-list">
      ${signedIn || st !== "off" ? warRow("apptip", "Device alerts", alertLabel[st], "Manage", "open") : ""}
      ${typeof PWA !== "undefined" && PWA.canOffer() ? menuLink("Install app", "pwainstall") : ""}
    </div></div>`;
}
function spellsSheet() {
  return head(null, "Spell book", "Every ability and its recharge") + `<div class="body">${Object.entries(CLASSES).map(([ck, c]) => `<div class="sec"><h3>${c.name}</h3><div class="spellrow">${[...c.abilities.map(a => [a.key, a.name, a.desc]), ["ult", c.ult.name, c.ult.desc]].map(([k, n, d]) => `<div class="spell"><img alt="" src="${spellURL(ck + "_" + k, 64)}"><b>${esc(n)}</b><small>${PASSIVE[ck] === k ? "Passive" : (COOLDOWN[ck][k] * BAL.cd).toFixed(0) + "s recharge"}</small><span>${esc(d)}</span></div>`).join("")}</div></div>`).join("")}</div>`;
}

const ABIL_STATS = {
  warrior: { a1: (r, s) => [["Damage", `${ext([25, 35, 45], r) + Math.round(s.atk * .3)} to everyone nearby`], ["Radius", s.pick === "Wide Arc" ? "2.2 tiles" : "1.5 tiles"]],
    a2: r => [["Blocks", `${ext([40, 50, 60], r)}% of damage for 4s`]], a3: r => [["Allies' attack", `+${ext([20, 30, 40], r)}% for 6s`], ["Radius", "3 tiles"]],
    ult: r => [["Effect", `Can't die for ${ext([6, 7, 8], r)}s, heals 40%`], ["Blast", `${ext([260, 360, 460], r)} and a 2.5s stun nearby`], ["Fires", "Below 50% health or when swarmed. Once per fight"]] },
  mage: { a1: (r, s) => [["Damage", `${ext([105, 145, 190], r) + Math.round(s.atk)}`], ["Range", "4.5 tiles"]], a2: r => [["Damage", `${ext([40, 55, 70], r)} around you`], ["Slow", "40% for 3s"]],
    a3: () => [["Distance", "3 tiles"]], ult: r => [["Damage", `${ext([520, 700, 900], r)} in a 3-tile area, ${ext([320, 420, 520], r)} to castles`], ["Delay", "1.6s, then stuns 1.5s. Once per fight"]] },
  archer: { a1: (r, s) => [["Damage", `${ext([60, 85, 110], r) + Math.round(s.atk * .4)} along a line`], ["Length", "5.5 tiles"]], a2: r => [["Damage", `${ext([30, 42, 55], r)} in an area`], ["Radius", "1.5 tiles"]],
    a3: r => [["Dodge chance", `${ext([10, 18, 25], r)}%`]], ult: r => [["Damage", `${ext([70, 95, 125], r)} every 0.4s for 5.6s`], ["Radius", "3.4 tiles. Once per fight"]] },
  shaman: { a1: r => [["Healing", `${ext([8, 12, 16], r)} per second`], ["Lasts", "6s, 2.5-tile radius"]], a2: r => [["Damage", `${ext([65, 85, 100], r)}, 20% less per jump`], ["Jumps", `${ext([2, 3, 3], r)}`]],
    a3: r => [["Attack speed", `+${ext([25, 35, 45], r)}% for 8s`], ["Radius", "4 tiles"]], ult: r => [["Summons", `${r >= 3 ? 4 : 3} wolves, ${ext([420, 560, 700], r)} HP and ${ext([45, 60, 75], r)} attack`], ["Lasts", "45s. Once per fight"]] },
  rogue: { a1: (r, s) => [["Damage", `${ext([95, 135, 175], r) + Math.round(s.atk)}`], ["Bonus", "×1.5 if they're fighting someone else"]], a2: () => [["Effect", "Nearby enemies miss half their attacks"], ["Lasts", "3s"]],
    a3: r => [["Poison", `${ext([7, 10, 13], r)} damage per second for 4s`]], ult: r => [["Damage", `${ext([520, 700, 900], r)} to a hero (×1.6 below ${Math.round(ext([.5, .55, .6], r) * 100)}% health), ${ext([200, 280, 360], r)} to all nearby`], ["Range", "7 tiles. Once per fight"]] },
};
function champNow(gear) { const g = gear || S.gear, b = CHAMP[S.cls]; return { hp: Math.round(b.hp * (1 + .08 * (level() - 1)) * vigMul(S.ranks.a4)), atk: Math.round(b.atk * (1 + .06 * (level() - 1)) * vigMul(S.ranks.a4)) }; }
const abbr = n => (n.includes(" ") ? n.split(" ").map(w => w[0]).join("").slice(0, 2) : n.slice(0, 2));
function abilLines(k, r) {
  if (!r) return null;
  if (k === "a4") return [["Health", `+${Math.round(VIG_PER * 100 * r)}%`], ["Damage", `+${Math.round(VIG_PER * 100 * r)}%`]];
  const st = { ...champNow(), pick: S.picks[k] }, lines = ABIL_STATS[S.cls][k](r, st);
  if (PASSIVE[S.cls] !== k) lines.push(["Recharge", `${(COOLDOWN[S.cls][k] * BAL.cd * (1 - .1 * (r - 1)) * (S.gear.charm >= 2 ? .8 : 1)).toFixed(1)}s`]);
  return lines;
}

const PATCHES = [
  { v: "v1.47.4 · Traitor badge, cast-out alliances & bomb fuse FX", date: "2026-12-21", size: "small",
    small: [
      "Once a betrayal fires, all non-Guard units prioritise the betrayed Castle (Base betrayal) or betrayed Hero then Castle (Hero betrayal), staying on target even if your own castle is attacked.",
      "Revealing a betrayal now casts only the traitor out of the alliance while the remaining two allies stay allied (allowing secondary betrayals); a cast-out traitor cannot be betrayed unless a bomb was already planted at their base.",
      "Added a post-match \"Branded a Traitor\" stamp animation and a war-long crimson TRAITOR badge (shown alongside King and Bronson).",
      "Upgraded the betrayal bomb detonation fuse with a pulsing circular warning ring, contracting target ring, and sparks matching the Powder Cart style.",
    ] },
  { v: "v1.47.3 · Betrayal replay timeline & hero positioning", date: "2026-12-21", size: "small",
    small: [
      "Hero betrayal now positions the traitor directly behind the victim from the start of the betrayal animation, dropping the victim's health bar at the exact moment of the red slash.",
      "Betrayal animations are now baked into the replay timeline so they can be scrubbed frame-by-frame and rewatched every time you replay a battle.",
    ] },
  { v: "v1.47.2 · Powder Cart blast radius", date: "2026-12-21", size: "small",
    small: [
      "Powder Cart blast radius is now 1.5 tiles (covering 1 tile around the cart) with a matching pulsing detonation ring, so carts destroyed outside a wall can no longer blast a castle behind it.",
    ] },
  { v: "v1.47.1 · Betrayal bomb pure damage & close escort", date: "2026-12-21", size: "small",
    small: [
      "Betrayal bombs now deal exact 50% castle max HP pure damage, bypassing castle armour.",
      "Escort units now accompany the traitor hero right next to the allied castle (still peeling off if attacked) so they are immediately in position to finish the keep after detonation.",
    ] },
  { v: "v1.47 · Betrayal overhaul & fire pillar explosions", date: "2026-12-21", size: "large",
    large: [
      "Overhauled Betrayal to start immediately at battle start (no activation conditions), override target orders until betrayed allies fall, escort the hero with Front units that ignore third-party aggro, hold ground outside allied keeps, and peel off attacked units as decoys.",
      "Streamlined the Alliance menu into Leave alliance vs Betray alliance, with choice of Betray Base (1 or both allies; visits both keeps before detonating together, with a dying-hand remote trigger if slain en route) or Betray Hero (1 ally only; stands behind the victim for a sudden red slash dealing 50% max HP pure damage, then hunts their hero and castle).",
      "Added custom betrayal taunts per target (defaulting to \"Omae wa mou shindeiru\") shown during the dimmed spotlight betrayal cinematic, plus a camera lock that stays on the betrayal fight until you retap Hero or Keep.",
      "Upgraded bomb, Powder Cart, and Goblin Sapper explosions to an animated pixel-art pillar of fire, and restyled active green buttons with an ornate emerald finish.",
    ] },
  { v: "v1.46.1 · Defences, taunts and totems", date: "2026-12-20", size: "small",
    small: [
      "Towers and walls stay fixed once placed. You can still move a ground trap without moving the unit standing on it.",
      "Timber and stone walls have thicker diagonals that line up with their ends. A lone stone wall shows just the tower.",
      "In War profile, open By target to write one taunt for all castles and a different one for each rival hero. Blank lines use your elimination taunt.",
      "Grounding Totem keeps its carved face and glowing eyes. A soft green glow pulses every second, and sparks rise from allies it heals.",
      "Totem of the Titan has a taller, golden carving. Both totems shatter when destroyed and fade when they expire.",
      "Tap a totem to see its name and effects. Battle stats now credit Grounding Totem for its casts and healing.",
      "Patch notes show the newest updates first. Highlighted announcements keep their pin beside the title.",
    ] },
  { v: "v1.46 · War profile", date: "2026-12-20", size: "large",
    large: [
      "Open War profile in the Muster Hall to edit your registration. During play, find it under Menu → Current war.",
      "Preview and save victory and elimination taunts even after sealing orders. Clear a line to use a default.",
      "Save before the battle locks to use your new lines. Earlier replays keep their original lines.",
    ],
    small: [
      "Mini shields preview each pattern and emblem in your army colours. Your choices are highlighted in gold with a tick.",
      "Long skill and ultimate buttons wrap on narrow phones.",
      "Patch notes now show releases and announcements together by date.",
    ] },
  { v: "v1.45.1 · Walls and traps", date: "2026-12-20", size: "small",
    small: [
      "Units and heroes can stand on traps. Tap the unit, then Trap to move or sell the trap underneath.",
      "Decorative towers move to the ends as you extend a stone wall. Breaches leave bare ends beside the rubble.",
      "Wall details now show the full 35g refund on the turn you build it and the 17g sale price on later turns.",
    ] },
  { v: "v1.45 · Alliance Notice Board & Siege Buffs", date: "2026-12-20", size: "large",
    large: [
      "Alliance Notice Board: allied lords get a private Board tab inside Alliances to post coordination notices and share battle plans for Rehearse without leaking betrayals, bids, or bets.",
      "Siege engine health increased: Battering Ram 750 → 1500 HP, Powder Cart 240 → 1500 HP, and Catapult 450 → 900 HP.",
      "Alliance victory podium places the winning lord in the centre with allies flanking on the left and right.",
    ],
    small: [
      "Clerics now strictly heal injured allies and follow friendly troops, never attacking enemies.",
    ] },
  { v: "v1.44.3 · Battle health bars", date: "2026-12-20", size: "small",
    small: [
      "Rehearsals and replays now show the correct health for castles, heroes and troops as Lone Wolf starts or ends, even when you rewind.",
    ] },
  { v: "v1.44.2 · Main menu", date: "2026-12-20", size: "small",
    small: [
      "Open Patch notes directly from the title or map menu. Practice against bots is now beside the tutorial in Help & feedback.",
    ] },
  { v: "v1.44.1 · Reset plan safeguards", date: "2026-12-20", size: "small",
    small: [
      "Reset plan checks the items you fought with, even if you bought them back today. An incomplete starting plan now shows a warning before you confirm.",
    ] },
  { v: "v1.44 · War menus and deployment", date: "2026-12-19", size: "large",
    large: [
      "The title and map share a menu. Your wars handles switching and joining. Settings covers your account, sound and device. Find the guide under Help & feedback.",
      "Open the current war or Muster Hall for players, invitations and host controls. Hosts review the roster and saved battle time before starting.",
      "Army → Deploy brings placement, reserve, wave purchases and timing together. Select a soldier to swap places or preview a move to the Front.",
      "Seal opens the relevant editor and brings you back to review your orders.",
    ],
    small: [
      "Reset plan keeps earlier skills, items and rewards. In friends wars, reopening or resetting a draft no longer replaces the army that fought.",
      "Red wax buttons have short labels again. War details, schedules and wave counts appear on the parchment.",
      "Confirmation buttons have more space and stack on narrow screens. Longer reviews scroll above the buttons.",
      "Vampiric Fang has a shorter item description. Its healing is unchanged.",
      "You can choose an army colour, design a banner and enter taunts directly on the registration form. All three are optional.",
      "A full field stays at six when you swap a soldier from reserve. A swap keeps both soldiers.",
      "Castle transfers keep the two accounts you selected and show their names before you confirm.",
      "Admin keeps each group’s results and actions together, even when a previous request finishes late.",
      "Scheduled notices show their publication time before confirmation. Device alerts show when removal needs another try.",
    ] },
  { v: "v1.43 · Orders, combat and battle reports", date: "2026-12-19", size: "large",
    large: [
      "Seals wait for a successful save. Moving the battle time or starting early keeps everyone on the right day.",
      "Missed days keep your army orders without repeating wagers, rituals or ultimates. Gift refunds, dowries, betting odds and Rapier transfers now settle once.",
      "Fire Towers hit siege engines four times as hard. Taunts, shields, alliance breaks and surviving troops now resolve consistently.",
      "Reports show settled gold and combat stats. War highlights use saved clips and old replays keep their original maps.",
      "Practice uses your real standings and saved battles. Rewatching a battle leaves your campaign intact.",
    ],
    small: [
      "Timber and stone walls now meet the base of the upper post on both diagonals.",
      "You can take 60 gold for a deferred gift if you already own every choice.",
      "Heroes keep their registered class and retain their job when the map grows and space permits.",
      "Bots get one free Footman per wave and place the defences they buy.",
      "Leaving a house keeps the other members allied. Each Divine Rapier drops independently.",
      "An idle game stops resaving unchanged orders.",
    ] },
  { v: "v1.42.11 · Auto-advance", date: "2026-12-19", size: "small",
    small: [
      "Orders show as sealed once the server confirms the save. Starting early keeps everyone on the right planning day.",
      "Hosts can turn on auto-advance during registration. Each battle starts as soon as every human player seals, even if you’re playing alone against bots. The usual deadline still applies if someone is planning.",
    ] },
  { v: "v1.42.10 · Army controls, names and walls", date: "2026-12-19", size: "small",
    small: [
      "Army upgrades and descriptions scroll together. In Deploy, swipe to scroll or hold a soldier to drag. A full field no longer shows an extra Deploy slot.",
      "Rival names use the space beside Details. The Orders button, sheet titles and close buttons fit better on narrow screens.",
      "Allies explains how to edit sealed orders when alliance actions are disabled.",
      "Walls join in front of the far post and behind the near one. Trees overlap walls according to where their trunks stand on the map and in replays.",
      "Selected heroes show their items and equipped charm. Weapons and armour belong to soldiers.",
    ] },
  { v: "v1.42.9 · Lifesteal, orders and sound", date: "2026-12-19", size: "small",
    small: [
      "Lifesteal and other damage-based healing now count only health the target loses. Overkill and hits against the last health point protected by Avatar of War grant no healing.",
      "The shop explains which bonuses stack and when Daedalus overrides Crystalys. Hero selection and the damage chart now show current combat values.",
      "Armoury icons, upgrade dots and labels now fit inside their cards on small screens.",
      "Change or add targets stays open while you edit your orders or the game refreshes.",
      "On supported iPhones and iPads, game sound uses media playback even in Silent Mode. Tap to resume after an interruption. Mute also covers victory and betrayal sounds.",
    ] },
  { v: "v1.42.8: eliminate green map flashes & 60Hz frame-skip stutter", date: "2026-12-19", size: "small",
    small: [
      "Stopped routine live-sync updates from wiping and repainting the entire background map canvas when the layout hasn't changed, eliminating both the green flashes and periodic stalls in planning mode.",
      "Fixed the 60Hz frame-timing threshold that could drop frames on standard 60Hz screens, keeping both planning and replays at a smooth 60fps while still capping 120Hz phones at 60fps.",
      "Avoided clearing the canvas when its pixel size hasn't changed and immediately redrew after genuine resizes so the canvas never flashes blank.",
    ] },
  { v: "v1.42.7: fix mobile FPS drops & stuttering", date: "2026-12-19", size: "small",
    small: [
      "Fixed the main cause of mobile stuttering and low frame rates: cached the KING/BRONSON castle badge lookup and timezone clock formatter so the map and replay no longer rebuild Intl.DateTimeFormat and rescan every player's battle history on every frame.",
      "Kept pinch-zooming on the map running at full 60fps alongside dragging and replays.",
    ] },
  { v: "v1.42.6: diagonal walls, mobile performance, Rapier HUD, Rune & tooltip fixes, and same-day wall refunds", date: "2026-12-19", size: "small",
    small: [
      "Diagonally adjacent walls now auto-connect visually and seal their shared corners in battle, so diagonal castle seats can build clean defensive lines without corner gaps.",
      "Improved mobile frame rate and reduced phone heat by capping canvas resolution at 2x, removing real-time canvas shadow blurs, batching snowfall rendering, and throttling idle/background frames.",
      "Fixed Divine Rapier's +100 attack bonus not showing in the replay unit inspector (it now updates live whenever a hero holds, drops, or picks up the Rapier).",
      "Fixed Rune of Homecoming's shop tag and replay tooltip to show its 45s reusable cooldown instead of 'once per battle'.",
      "Fixed skill descriptions showing fractional counts such as '2.5 nearby enemies' on Earthgrab Totem (and similar integer counts on Chain Lightning, Healing Wave, Ward Totem, and Vanish).",
      "Walls built during the current planning phase now refund for 100% of their cost (35g), matching same-day unit and item refunds; older walls still sell for 50%.",
    ] },
  { v: "v1.42.5: replay wall inspection, hero heal & save reliability", date: "2026-12-19", size: "small",
    small: [
      "You can now tap any wall during a battle replay to highlight it and view its live health and tier in the bottom inspector bar.",
      "Heroes can now still disengage to heal at their castle while the base is under attack if other friendly units are nearby to help defend it.",
      "Improved planning-phase save reliability: pending purchases now flush immediately when switching apps or locking your phone, auto-retry when back online, and sync newer saves across tabs or devices instead of overwriting them.",
      "Reverted alliance names back to the original player leader names instead of animal crest names.",
    ] },
  { v: "v1.42.4: retreating ranged hero & castle defence fix", date: "2026-12-19", size: "small",
    small: [
      "Fixed ranged heroes (such as Archer on Hero Hunt) getting stuck at their castle when retreating to heal because shooting distant enemies kept resetting their 2-second home-heal timer.",
      "Heroes now prioritise defending their castle over resting to heal whenever the keep is under attack, and only rest to heal once the castle is safe.",
      "Aligned castle-defence fallback target radius with the alert radius so returning heroes engage invaders cleanly instead of pausing near the keep.",
    ] },
  { v: "v1.42.3: mobile layout & admin portal fixes", date: "2026-12-19", size: "small",
    small: [
      "Fixed the bottom unit strip and Reset Plan button overlapping the sealed orders command dock on mobile and tablet screens.",
      "Fixed horizontal overflow in the Admin Portal Notification Manager form on narrow phones.",
      "Fixed narrow-screen tab bars and sheet headers clipping close buttons on small mobile devices across Chrome, Safari, and Firefox.",
      "Fixed Admin Portal actions (loading wars, saving drafts, publishing announcements, and sending push notifications) failing silently when Firebase Functions had not been loaded yet in that session.",
    ] },
  { v: "v1.42.2: admin notification manager", date: "2026-12-19", size: "small",
    small: [
      "Added a Notification & Announcement Manager tab in the Admin Portal to publish custom in-game popups (with text, bullet lists, and uploaded or linked images) and broadcast push notifications without a deployment.",
    ] },
  { v: "v1.42.1: combat AI, routing, Rehearse button & Rapier spotlight", date: "2026-12-19", size: "small",
    small: [
      "Added a dedicated brown Rehearse button beside Seal Orders on the bottom bar, a grand pre-battle Divine Rapier spotlight, and a golden light beam with floating sword icon over the Rapier bearer during battle.",
      "Hold the Hill now lasts 3 minutes before marching on enemies, and the hidden surround-root is replaced by a visible 30%/50% surround-slow with a dashed orange ring and Pinned! callout.",
      "Mid-war joiners can now design their banner on their join day and set taunts anytime in the Banner tab, and Front heroes march in formation with their army until first contact.",
      "Heroes stay in base-defence fights until nearby invaders are cleared, help their own units under attack nearby, and route directly to neighbouring bases after razing an enemy castle.",
      "Fixed ranged units freezing in base, restored bottom guard squares on 12-player maps, fixed allied planning route lines, and made rival towers visible during planning.",
    ] },
  { v: "v1.42: combat, alliances & map overhaul", date: "2026-12-18", size: "large",
    large: [
      "Alliances now persist for fallen castles' armies, heroes defend nearby allies under attack, and armies route directly through allied flanks when shorter.",
      "Guard heroes stay within a tighter 4.5-tile leash, armies retreat to defend attacked castles, and sieging units fight back against defenders.",
      "Castle placements and tree blockades are now mirror-symmetric across player counts, and Divine Rapier is no longer limited to one buyer.",
      "Battles now run on a clock-aligned schedule right on the hour, and your device holds the day rollover until you close the scoreboard.",
    ],
    small: [
      "Fixed order saving loops and missing walls/towers across sealing and map resizes.",
      "Fixed declined or superseded alliance offers so they clear for all members, notify everyone, and show in Recent offer history.",
      "Added visible feedback for Shaman's Last Stand Offering and a BAN...KAI callout on hero ultimates.",
    ] },
  { v: "v1.41.1: full-price same-day item refunds", date: "2026-12-18", size: "small",
    small: [
      "Items bought during the current planning phase now refund for the full price paid (including Market Day discounts); older items and free gifts still sell for half price.",
    ] },
  { v: "v1.41: Santa Has Come to Town", date: "2026-12-18", size: "large", img: "icons/ui/santa_event.jpg",
    large: [
      "Added Santa on the Hill neutral boss guarding the central hill every battle: scales in health and attack from Day 1 to Day 7, fights off intruders with his candy-cane staff and chilling gift blast, and awards 60 + 30 × day gold plus a random hero item (Tier 1–3 by day, or its gold value if full) to the lord who lands the killing blow.",
      "Added a seasonal Christmas battlefield theme: painted snowy terrain, snow-dusted decorated Christmas trees, frosted stone roads and central plaza, snow-capped standing stones, gentle snowfall, and Christmas hats on all hero sprites.",
      "Added a one-time Santa Has Come to Town announcement popup explaining the seasonal boss and rewards.",
    ] },
  { v: "v1.40.1: preserve armies on map resize", date: "2026-12-18", size: "small",
    small: [
      "Rivals' heroes, units, and walls from earlier battles now automatically remap to their castles' new positions whenever the map resizes mid-war, keeping them visible, inspectable, and ready for test simulations.",
      "Newly added mid-war bots and players also appear on the map immediately, and carried-forward orders remap cleanly across any future map size change.",
    ] },
  { v: "v1.40: mid-war seat expansion & bot takeover", date: "2026-12-18", size: "large",
    large: [
      "Hosts can now expand an active war up to 12 lords from Host settings, restructuring the map, remapping every lord's placed pieces to their new castle, and adding bots at the war's average hero level.",
      "Invited friends can now take over any open bot seat mid-war from the Friends Game screen, starting at 0 points (last place) with the war's average hero level and cumulative gold for the current day.",
    ] },
  { v: "v1.39: betrayal overhaul", date: "2026-12-18", size: "large",
    large: [
      "Betrayal ambush & army escort: when betraying an alliance, your hero and Front army march together to plant bombs on each allied keep in turn, detonate them together, and immediately finish the castles.",
      "Mutual target flip & alliance shatter: on detonation, the betrayer and betrayed allies immediately become each other's primary targets, and the entire alliance shatters afterwards so surviving allies must form a new group to regroup.",
      "Duration-scaled betrayal points: each betrayed ally knocked out now awards +2 points plus +1 point for every consecutive prior day the alliance held (e.g. 4 pts on Day 3 for one ally, 8 pts for two), computed server-side from battle history.",
      "Removed the permanent +20% feud damage bonus for the rest of the war (betrayers and victims still cannot ally again).",
    ] },
  { v: "v1.38.3: Tavern label & guide updates", date: "2026-12-18", size: "small",
    small: [
      "Kept the main game label as Tavern (reserving Jared's Tavern for the opening popup and push notification).",
      "Updated the tutorial wizard and in-game guide with the Tavern, Betting, 5-minute Sudden Death, and spoiler-free results.",
    ] },
  { v: "v1.38.2: Jared's Tavern polish & betting odds", date: "2026-12-18", size: "small",
    small: [
      "Added the Jared's Tavern opening popup (now only dismissed after you tap Visit or Close) and admin broadcast push notification.",
      "Matched the Tavern map button colour to the Shop button for a consistent look.",
      "Updated the Tavern betting market selector (Day Winner vs First Knocked Out) to a clear highlighted toggle.",
      "Tuned Tavern betting odds so the top 3 favourites pay 1.4×, 1.5×, and 1.6×, with 4th place at 2.0× scaling up to 6.0×.",
    ] },
  { v: "v1.38.1: alliance privacy & What's New fix", date: "2026-12-18", size: "small",
    small: [
      "Private same-day alliances stay anonymous when another alliance invites one of their members: the invite goes out once the sender's ally approves, and the invited lord can decline or accept and switch alliances before dusk.",
      "What's New popup now only marks a release as seen after you tap Got it or open Full patch notes, so startup transitions no longer dismiss it prematurely.",
    ] },
  { v: "v1.38: real-time alliances & public/private diplomacy", date: "2026-12-18", size: "large",
    large: [
      "Real-time Alliance Houses: invites, declines, and 3rd-member approvals now resolve live during the planning window (including Day 1), auto-expiring conflicting proposals immediately.",
      "Public or Private alliance visibility toggle added to War Setup and Muster Hall host controls (Private by default; Public broadcasts newly formed alliances live to all lords).",
      "Starting tonight cards now appear in both Diplomacy and War Alliances, and newly formed allies are automatically shielded from your Target list.",
      "Scouting hints & tighter Front orders: target lists now show yesterday's build tags, Neighbours, and who hit you; Front armies ignore passing third-party distractions unless blocked; and Combat target priorities now include Enemy castle for Hero, Melee, and Ranged.",
    ],
    small: [
      "Practice mode bots now evaluate alliance proposals immediately on the spot.",
    ] },
  { v: "v1.37: spoiler-free results, Sudden Death overhaul & open hosting", date: "2026-12-18", size: "large",
    large: [
      "New Tavern under Shop with Betting and Mercenaries tabs: place 25g-step wagers (no gold cap) on Day Winner or First Knocked Out with rank-based odds (top 3 pay under 2×; underdogs up to 6×), revealed publicly before battle and paid out at the end. Mercenaries move into the Tavern from Day 4.",
      "Spoiler-free battle alerts and results: push notifications no longer announce the winner, and a spoiler-free screen lets you watch the replay before seeing the scoreboard.",
      "Sudden Death moved to 5:00 with a 2-minute fight cap; reinforcement wave deadlines aligned to 1:30, 3:00, and 4:30.",
      "Fairer Sudden Death hero entry health: living and mid-respawn heroes both enter based on remaining revives (100% HP with 2 left, 80%+ with 1 left, 60%+ with 0 left, ignoring remaining respawn timers). Armies from destroyed castles are disqualified from Sudden Death.",
      "Any signed-in player can now create and host a new war directly from Manage Wars.",
      "Heroes no longer heal at base during combat — they must stand still and stay out of combat for 2 seconds before slowly regenerating.",
      "Unit kill gold rewards set to 5% of unit cost, hero kill gold per level reduced to 5g (from 9g), and top-3 leaderboard bounties doubled for keeps while paying 1/3rd for their heroes.",
      "Share scorecards redesigned to match the in-game scoreboards with hero sprites, medals, K/D/A stats, and badges.",
    ],
    small: [
      "Fixed the results popup failing to appear for players on launch.",
      "Hero kill taunts now trigger on all enemy hero kills.",
      "Item Shop page arrows remain unlocked after orders are sealed so you can browse items freely.",
      "Leaderboard crowns and catch-up icons are hidden on Day 1 before ranks exist.",
      "Fixed the Ideas / Feedback / Fixes tab bar being covered by list items.",
      "Alliances are now named after their animal crest (e.g. Alliance of the Wolf, Alliance of the Eagle).",
      "Added an Admin Portal in Manage Wars for site administrators, and separated mandatory patch notes into Large (login popup) and Small (changelog only) updates.",
    ],
  },
  { v: "v1.36: sharper skill tree identities", date: "2026-12-13", size: "large", fixes: [], balance: [
    "Warrior: Shield Bash grants a short self-shield; Berserker's Blood Rage increases damage taken per stack and Avatar of War no longer heals on cast; Tactician's Inspiring Presence replaces Fortify to boost nearby soldiers' damage.",
    "Shaman: Stormcharged replaces Thunderclap for bonus damage to slowed targets; Totemic's War Drum Pulse grants magic resist inside Grounding Totem; Ancestral's Spirit Leech heals on basic attacks as well as abilities.",
    "Rogue, Mage & Ranger: En Garde replaces Backstab for Duelist; Searing Flames replaces Melt Armour for Pyromancy; Arcane's Disrupt casts at spell range and Arcane Siphon replaces Arcane Missiles; Trapper's Entangling Wire boosts damage to rooted foes.",
  ], changes: [
    "Every hero skill tree is aligned to a distinct strategic style with clearer strengths, weaknesses, and counterplay.",
  ] },
  { v: "v1.35: six-unit field cap and unit-type upgrades", date: "2026-12-11", fixes: [], balance: [
    "Deployable field unit cap raised from 4 to 6, with higher recruitment prices for elite units.",
    "Individual soldier levels replaced by two-tier tactical upgrades per unit type that apply to all soldiers of that type across field and waves.",
  ], changes: [
    "Army Train tab replaced by Upgrades; selling individual soldiers moved to Deploy and the map unit strip with a confirmation popup.",
  ] },
  { v: "v1.34: UI redesign, closer combat and bot economy", date: "2026-11-29", fixes: [], balance: [
    "All ranged attacks and spells capped at 1 to 2 tiles; all movement speeds slowed by 30%.",
    "High-level hero attack scaling and damage to soldiers and castles buffed; Rogue's 60% below-half-health execute bonus removed.",
  ], changes: [
    "Full-bleed painted battlefield with floating HUD islands, guided Today checklist, and consistent fixed-height menus with pinned action bars.",
    "Bot lords now progress from a real daily gold budget across castles, armies, waves, gear, items, and defences.",
  ] },
  { v: "v1.33: Guard and Front only", date: "2026-11-28", fixes: [], balance: [], changes: [
    "The left and right flanks are gone: the tiles round your castle are the Guard, and the rest of your field is the Front.",
    "Flank plans (Screen and Raid) are gone, and bot heroes always lead the Front.",
    "Waves no longer pick a zone: they join the Front. A lord beside you is attacked straight along the side; anyone else through the middle.",
  ] },
  { v: "v1.32: smarter casting", date: "2026-11-28", fixes: [], balance: [], changes: [
    "Area spells wait for 2+ enemies or a hero, Healing Wave for an ally below 70% health, and the Mage teleports only when overwhelmed.",
  ] },
  { v: "v1.31: free casting", date: "2026-11-27", fixes: [], balance: [
    "Rogue: 580 health and 14% armour (was 510 and 8%); Ambush and Poisoned Blades deal less.",
    "Arcane: longer reach and extra attack damage, stronger Disrupt, Arcane Missiles every 3rd attack. Fireball and Chain Lightning softer and slower to recharge.",
    "Taunting Shout weaker; Headshot, Grounding Totem, Command Banner, Vanish and the Archer's attack stronger.",
    "Poisoned Blades: every 2nd hit spreads a poison stack to a nearby enemy.",
    "Buffs for Totemic (totem every 10s), Shadow (Smoke Bomb, Shadow Dance), Trapper (Spike Trap, Net Shot), Berserker (Cleave, Bloodthirst) and Tactician (Sapper Coordination, Rallying Charge).",
  ], changes: [
    "Hero skills cast whenever they are ready and an enemy is in reach. Ultimates cast when an enemy hero is in reach, 4+ enemies are, or in sudden death.",
  ] },
  { v: "v1.30: hired mercenaries march in", date: "2026-11-26", fixes: [], balance: [], changes: [
    "In the pre-battle auction, a hired group's lead sprite now walks from the auction panel to its lord's card and stands there with its name underneath. All lord cards are the same size.",
  ] },
  { v: "v1.29: mercenaries look like monsters", date: "2026-11-26", fixes: [], balance: [], changes: [
    "Mercenaries have new creature sprites (troll, orc, ogre, centaur, dark elf, necromancer, skeleton) and a floating gold coin over their heads in replays instead of the MERC label.",
  ] },
  { v: "v1.28: base skills", date: "2026-11-26", fixes: [], balance: [], changes: [
    "Every hero has a base skill (Ground Slam, Healing Wave, Flicker Strike, Teleport, Piercing Shot): 3 ranks, and one point opens the three trees.",
    "The ultimate needs hero level 12 and ten points in its tree. One ultimate per hero, as before.",
    "Mage: Blink & Disrupt is now Disrupt (silence only); the teleport is the base skill.",
    "The \"Cast when\" choice is gone: every skill casts as soon as its own condition holds and it has recharged.",
  ] },
  { v: "v1.27: the new rules in every war", date: "2026-11-26", fixes: [], balance: [], changes: [
    "From the 26 Nov battle, real wars use the practice rules: army zones, Front plans and flanks, army temper, three carried-over targets, fixed battle timing, stronger talents and items, rivals that answer their attackers, and mercenaries that arrive 10 seconds in.",
    "Maps are back to their earlier size in practice and wars.",
    "The Rogue and Archer are slower (2 and 1.9 tiles a second); the Rogue is at most 10% faster while hidden, and Flicker Strike reaches 3.5 tiles.",
    "Combat reach is no longer a setting: melee fighters join a fight within 2 tiles, ranged within 3, and once fighting an army they can pick any of its fighters within 5 tiles.",
  ] },
  { v: "v1.26: practice changes", date: "2026-11-26", fixes: ["Practice no longer favours some seats with the new battle timing."], balance: [], changes: [
    "Practice: up to three targets in order, kept from day to day and confirmed each day; roomier maps; talents 25% and item bonuses 15% stronger.",
    "Practice: rivals answer yesterday's attacker; mercenaries arrive 10 seconds in with a MERC tag; the Rogue follows your Combat settings like every hero.",
    "Real wars keep the current rules until a start date is chosen.",
  ] },
  { v: "v1.25: army zones (practice)", date: "2026-11-25", fixes: [], balance: [], changes: [
    "Practice only for now: where you place a soldier sets its job (Guard, Front, left or right flank); one #1 target; Front plans Assault, Siege, Hero hunt and Hold the hill; flanks Screen or Raid; an army temper replaces stance and fall-back.",
    "Practice battles no longer roll each soldier's opening timing, so the same orders give the same battle. Holding the hill longest scores 2 points.",
    "Real wars keep the current rules until a start date is chosen.",
  ] },
  { v: "v1.24: drawn icons", date: "2026-11-25", fixes: ["After a host deletes a war, closing a screen no longer shows an old practice game."], balance: [], changes: [
    "Emoji across the game are replaced with icons drawn in the game's own style: medals, prizes, stats and buttons.",
    "The shared battle text is plain words, without emoji.",
  ] },
  { v: "v1.23: share the day", date: "2026-11-24", fixes: [], balance: [], changes: [
    "The battle report has a Share the day button: a picture and a few lines about the day's battle to send to your group chat.",
  ] },
  { v: "v1.22: betray the whole alliance", date: "2026-11-24", fixes: [], balance: [], changes: [
    "From the 26 Nov battle, with two or more allies you can betray them all at once: bombs go off in every allied keep together.",
    "The betrayal time is picked from time slots (0:00 to 2:30 into the battle) or conditions, like their army being gone.",
  ] },
  { v: "v1.21: disbanding and crests", date: "2026-11-24", fixes: [], balance: [], changes: [
    "From the 25 Nov battle, a disbanded alliance still fights together that night and ends from the next battle.",
    "Each alliance has a crest over its castles and heroes, and betrayals get their own moment in the replay.",
  ] },
  { v: "v1.20: a calmer start", date: "2026-11-23", fixes: [], balance: [], changes: [
    "The Mercenary Camp opens by itself only on day 4, and bounties start after day 1.",
  ] },
  { v: "v1.19: the crowning and faster heroes", date: "2026-11-20", fixes: [], balance: [
    "From the 23 Nov battle, heroes gain 3 to 4 levels a battle, up to level 25.",
  ], changes: [
    "A war now ends with a crowning ceremony for the top three.",
    "From the 23 Nov battle, day 7 alliances hold until only one is left, then break and fight it out.",
  ] },
  { v: "v1.18: hero rebalance", date: "2026-11-20", fixes: [], balance: [
    "Every hero rebalanced, with its own damage and armour type. Resting at home heals; regeneration items are weaker.",
    "Reinforcement waves go out 20 seconds apart. Killing a lord through betrayal pays triple castle points.",
  ], changes: [
    "You can no longer target your own allies.",
  ] },
  { v: "v1.17: install and alerts", date: "2026-11-20", fixes: [], balance: [], changes: [
    "Install the game in one step, and get an alert when the battle has been fought.",
  ] },
  { v: "v1.14 to v1.16: reinforcement waves", date: "2026-11-20", fixes: [], balance: [], changes: [
    "Each wave has its own deadline (0:45, 1:30, 2:15) and can rush out early when enemies reach your castle.",
    "When your castle drops below 75%, 50% and 25% health, the next wave rushes out to defend it.",
  ] },
  { v: "v1.13: placement points", date: "2026-11-20", fixes: [], balance: [], changes: [
    "One point per place (last scores 1), plus 2 for winning.",
    "The lords in a war are locked when registration closes.",
  ] },
  { v: "v1.12: alliances rebuilt", date: "2026-11-19", fixes: [], balance: [], changes: [
    "Alliances are groups that every member agrees to. Winning allies share the top places.",
    "The last lord standing outside every alliance becomes the lone wolf, with stronger army and castle.",
  ] },
  { v: "v1.11: How to play", date: "2026-11-19", fixes: [], balance: [], changes: [
    "A new How to play guide, in chapters with pictures.",
  ] },
  { v: "v1.10: item shake-up", date: "2026-11-18", fixes: [], balance: [
    "Weak items made worth buying, and healing items toned down.",
  ], changes: [] },
  { v: "v1.9: skills and towers", date: "2026-11-18", fixes: [], balance: [
    "Every skill point now adds an even step.",
  ], changes: [
    "Towers can be upgraded and compared before you buy. The battle report shows kills, deaths and damage.",
  ] },
  { v: "v1.8: simpler orders", date: "2026-11-18", fixes: [], balance: [], changes: [
    "Orders are now an army plan, one fall-back condition and a hero stance.",
  ] },
  { v: "v1.6 and v1.7: walls, traps and sudden death", date: "2026-11-18", fixes: [], balance: [], changes: [
    "Walls block everyone, traps stay where you put them, and there are new traps and towers.",
    "Sudden death closes the fight into a central arena.",
  ] },
  { v: "v1.5: the end of a war", date: "2026-11-17", fixes: [], balance: [], changes: [
    "A war-end ceremony, a Muster Hall between wars, a castle guard and a survivor bonus.",
  ] },
  { v: "v1.4: fewer, better soldiers", date: "2026-11-16", fixes: [], balance: [], changes: [
    "Four soldiers start on the map, and more join in waves you buy.",
    "A new mercenary every day, and you can play several wars at once.",
  ] },
  { v: "v1.3: twists and contracts", date: "2026-11-15", fixes: [], balance: [], changes: [
    "A twist every day, daily contracts for bonus points and gold, and rehearsals before you seal.",
  ] },
  { v: "v1.1 and v1.2: targets and items", date: "2026-11-14", fixes: [], balance: [], changes: [
    "Pick up to three targets a day. Castles are worth 3 points. Items matter more, with a free gift.",
  ] },
  { v: "v1.0: play with friends", date: "2026-11-12", fixes: [], balance: [], changes: [
    "Online wars with friends, bot lords, hero skill trees and reinforcement waves.",
  ] },
];
function patchSheet() {
  const sec = (t, a) => a && a.length ? `<div class="sec"><h3>${t}</h3><ul class="notes">${a.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  const badge = s => s === "large" ? `<span class="adm-tag host">Major</span>` : s === "small" ? `<span class="adm-tag">Small</span>` : "";
  // Release dates are calendar days. Compare them with the same local day shown on each notice.
  const entries = PATCHES.map(patch => ({ patch, day: Date.parse(patch.date + "T00:00:00"), time: 0 }));
  const notices = window.DS?.announcements;
  for (const notice of Array.isArray(notices) ? notices : []) {
    if (!notice?.active || notice.inPatchNotes === false) continue;
    const time = notice.publishedAt || notice.createdAt || 0;
    const day = time && new Date(time).setHours(0, 0, 0, 0);
    entries.push({ notice, day: day || 0, time });
  }
  // A pin marks the title. Keep same-day releases in PATCHES order, then newest notices first.
  entries.sort((a, b) => b.day - a.day ||
    Number(!!b.patch) - Number(!!a.patch) || b.time - a.time);
  const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  const html = entries.map(({ patch: p, notice: a, day }) => {
    const date = day ? ` <small class="muted">· ${shortDate.format(day)}</small>` : "";
    if (p) return `<h3>${esc(p.v)} ${badge(p.size)}${date}</h3>${p.img ? `<div class="santa-ev-banner" style="margin:6px 0 8px"><img alt="" src="${p.img}"></div>` : ""}${sec("Large changes", p.large)}${sec("Small changes & fixes", p.small)}${sec("Bug fixes", p.fixes)}${sec("Balance", p.balance)}${sec("Game changes", p.changes)}`;
    const catLbl = (typeof ANN_CAT_LABEL === "object" && ANN_CAT_LABEL[a.category]) || "Announcement";
    const catCls = (typeof ANN_CAT_CLS === "object" && ANN_CAT_CLS[a.category]) || "ok";
    return `<h3>${a.pinned ? "📌 " : ""}${esc(a.title)} <span class="adm-tag ${catCls}">${esc(catLbl)}</span>${date}</h3>${a.sub ? `<p class="muted" style="margin:-2px 0 6px">${esc(a.sub)}</p>` : ""}${a.image ? `<div class="ann-banner" style="margin:6px 0 8px"><img alt="" src="${esc(a.image)}"></div>` : ""}<div class="sec"><div class="ann-text">${typeof formatAnnBody === "function" ? formatAnnBody(a.body) : `<p class="ann-p">${esc(a.body)}</p>`}</div></div>`;
  }).join("");
  return head(null, "Patch notes", "What has changed in Daily Siege") + `<div class="body">${html}
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
}

function goldSheet() {
  let under = 0; if (isLive()) { const ck = liveClock(), pts = standings(ck.week), ids = rosterFor(ck.week).map(p => p.uid); under = catchUpFor(LIVE.uid, pts, ids); }
  const cb = CASTLE_INCOME[(S.castle || 1) - 1], ct = S.castle || 1, row = (img, l, v, c = "") => `<div class="trs${c}"><img alt="" src="${img}"><b>${v}</b><span>${l}</span></div>`, tot = baseIncome(curDayNo()) + cb + under;
  return head(null, "Treasury", "What you have and what tomorrow brings") + `<div class="body"><div class="trgrid">
    ${row("icons/ui/gold.webp", "gold to spend now", avail(), " big")}${reserved() ? row("icons/ui/allies.webp", "promised in offers and bids", reserved()) : ""}
    ${row("icons/ui/day.webp", "daily pay", "+" + baseIncome(curDayNo()))}${cb ? row(`icons/ui/castle${ct}.webp`, `from your ${tierName(ct)}`, "+" + cb) : row("icons/ui/castle1.webp", `from your castle. A Fortress pays +${CASTLE_INCOME[1]} a day`, "+0")}${under ? row("icons/ui/coin.webp", "catch-up gold", "+" + under) : ""}
    ${row("icons/skills/archer_b3_t3b.webp", "tomorrow before spoils", "+" + tot, " sum")}</div>
    <div class="row" style="margin-top:12px"><button class="btn small" data-act="open" data-v="bounties">Battle bounties &amp; spoils</button></div></div>`;
}

function bountiesSheet() {
  return head("icons/ui/gold.webp", "Battle bounties", "Gold earned from last hits and the hill") + `<div class="body">
    <div class="sec tight"><h3>Last-hit spoils</h3><ul class="notes">
      <li><b>Soldiers, towers &amp; mercenaries:</b> 5% of unit cost per last hit (+${GOLD_KILL.militia}g militia, +${GOLD_KILL.guard}g free guard, +${GOLD_KILL.summon}g summon).</li>
      <li><b>Enemy heroes:</b> ${HERO_KILL_BASE}g + ${HERO_KILL_PER_LVL}g per hero level (plus +8% per level if they outlevel your hero).</li>
      <li><b>Enemy keeps:</b> +125g for landing the killing blow on a castle.</li>
    </ul></div>
    <div class="sec tight"><h3>Top-3 leader bounty</h3><ul class="notes">
      <li>From Day 2 onward, top-3 lords carry a leaderboard bounty: <b>+${BOUNTY.base + BOUNTY.rank[0]}g</b> (1st), <b>+${BOUNTY.base + BOUNTY.rank[1]}g</b> (2nd), or <b>+${BOUNTY.base + BOUNTY.rank[2]}g</b> (3rd), plus <b>+${BOUNTY.perLvl}g</b> per hero level.</li>
      <li>Razing their <b>keep</b> pays the full bounty; slaying their <b>hero</b> pays <b>1/3rd</b> of the bounty.</li>
    </ul></div>
    <div class="sec tight"><h3>Centre hill bonuses</h3><ul class="notes">
      <li><b>Holding the hill:</b> +2g every 2 seconds while your side controls the centre.</li>
      <li><b>Hill kills:</b> Last hits inside the hill pay <b>1.5×</b> gold, and while your hero stands on the hill your army earns <b>+25%</b> bonus gold.</li>
    </ul></div>
    <div class="row"><button class="btn small" data-act="open" data-v="gold">← Back to Treasury</button></div></div>`;
}

function daySheet() {
  const ck = isLive() ? liveClock() : null, m = ck ? ck.minsToLock : null, left = m != null ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : countdown();
  const lastId = isLive() ? latestBattleKey() : (LASTP ? "practice" : null), lastD = lastId && reportData(lastId);
  const me = isLive() ? LIVE.uid : "you", mine = lastD && lastD.results ? lastD.results.find(r => r.pid === me) : null;
  const ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  const track = `<div class="daytrack">${[1, 2, 3, 4, 5, 6, 7].map(d => `<span class="dt${d < DAY ? " done" : d === DAY ? " now" : ""}"><b>${d}</b><small>${d === 7 ? "Final" : "Day"}</small></span>`).join("")}</div>`;
  const repCard = lastD && mine
    ? `<div class="sec tight"><h3>Last battle · Day ${lastD.day}</h3><div class="rsum"><b>${mine.place === 1 ? (lastD.team ? "Victory, together" : "Victory") : ord(mine.place) + " of " + lastD.results.length}</b><span>${mine.points} pts · <i class="coin"></i> ${signedGold(lastD.gold[me] ?? mine.gold ?? 0)}g</span></div><div class="row"><button class="btn small wood" data-act="rep">Open full report</button><button class="btn small" data-act="rwatch" data-v="${lastId}">Watch replay</button></div></div>`
    : `<div class="sec tight"><h3>Battle chronicle</h3><p class="muted">${isLive() ? firstBattleNote() : "No practice battle fought yet. Seal your orders to fight tonight's battle."}</p></div>`;
  const tw = typeof twistStripHTML === "function" && contractsOn() ? `<div class="sec tight"><h3>Today's twist</h3>${twistStripHTML()}</div>` : "";
  return head(null, `Day ${DAY} of 7`, "War chronicle & battle countdown") + `<div class="body">
    <div class="sec tight"><h3>War progress</h3>${track}<div class="stats"><div class="stat"><b>⏳ ${left}</b><span>${autoStartOn() ? "until deadline" : "until orders lock"}${isLive() ? ` (${lockLabel(LIVE.config)})` : ""}</span></div><div class="stat"><b>${S.locked ? "✓ Sealed" : "Not sealed"}</b><span>${S.locked ? "orders locked in" : "seal before lock"}</span></div></div>${autoStartOn() && mine ? `<p class="muted">${autoStartNote(LIVE.config)}</p>` : ""}</div>
    ${tw}
    ${repCard}
    ${abar(`<button class="btn ${S.locked ? "wood" : "wax"}" data-act="open" data-v="seal">${S.locked ? "Review sealed orders" : "Review & Seal Orders"}</button>`)}</div>`;
}

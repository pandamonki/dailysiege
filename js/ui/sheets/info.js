// Leaderboard, battle report, title, guide, spell book, damage types

const typeLine = ([a, r]) => `${ATK_TYPES[a].name} attack · ${ARMOUR_TYPES[r]} armour`;
// the attack and armour line with an i button that opens what each is strong and weak against (key: unique on the sheet)
const mulPct = m => Math.round(m * 100) + "%";
function typeInfo(types, key) {
  const [a, r] = types, open = sheet && sheet.tinfo === key, arm = { light: "Light", medium: "Medium", heavy: "Heavy", fortified: "Castles", hero: "Heroes" };
  const deals = Object.keys(arm).map(k => [arm[k], typeMultiplier(a, k)]), takes = Object.keys(ATK_TYPES).filter(k => k !== "pure").map(k => [ATK_TYPES[k].name, typeMultiplier(k, r)]);
  const chip = ([n, m], good) => `<span class="tm ${m > 1.02 ? (good ? "g" : "b") : m < .98 ? (good ? "b" : "g") : "n"}">${esc(n)} <b>${mulPct(m)}</b></span>`;
  return `<div class="tinfo${open ? " open" : ""}"><button class="tline" data-act="tinfo" data-v="${key}" aria-expanded="${open}"><span>${esc(ATK_TYPES[a].name)} attack · ${esc(ARMOUR_TYPES[r])} armour</span><i class="ibtn" aria-hidden="true">i</i></button>
    ${open ? `<div class="tmx"><div><small>${esc(ATK_TYPES[a].name)} attack deals</small><div class="tms">${deals.map(x => chip(x, true)).join("")}</div><small class="muted">${esc(ATK_TYPES[a].note)}</small></div>
      <div><small>${esc(ARMOUR_TYPES[r])} armour takes</small><div class="tms">${takes.map(x => chip(x, false)).join("")}</div></div><small class="muted">Green is good for this unit, red is bad. 100% is normal damage.</small></div>` : ""}</div>`;
}
function typesHTML() {
  const cell = v => `<td class="tm ${v > 1.05 ? "up" : v < .95 ? "down" : ""}">${Math.round(v * 100)}%</td>`;
  const HT = () => heroTypes(), who = (k) => [...Object.keys(CLASS_TYPES).filter(c => HT()[1] === k).map(c => [c]).map(([c]) => CLASSES[c].name), ...Object.entries(UNIT_TYPES).filter(([, t]) => t[1] === k).map(([u]) => UNITS[u].name), ...(k === "fortified" ? ["Castles"] : [])].join(", ");
  const uses = (k) => [...Object.keys(CLASS_TYPES).filter(c => HT()[0] === k).map(c => [c]).map(([c]) => CLASSES[c].name), ...Object.entries(UNIT_TYPES).filter(([, t]) => t[0] === k).map(([u]) => UNITS[u].name), ...(k === "pierce" ? ["Castle towers"] : []), ...(k === "pure" ? ["Traps"] : [])].join(", ");
  return `<p class="muted">Every attack has a type and every body has an armour class. The table shows how much damage each attack type deals to each armour class. Every hero wears Hero armour. Attacks use Hero damage unless a skill specifies another type. Apply the percentages below before individual armour and block.</p>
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
    const ids = ["you", ...RIVALS.map(r => r.id)], botLvl = Math.min(heroMaxLvl(), pracLvl(DAY)); // the same levels the practice battle uses
    return ids.map(id => { const rv = RIVALS.find(r => r.id === id); return { id, me: id === "you", name: rv ? rv.name : "You", color: rv ? rv.color : MY_COLOR, banner: rv ? rv.banner : S.banner, cls: rv ? (seeArmies() ? rv.cls : null) : S.cls, lvl: rv ? botLvl : level(), pts: pts[id] || 0, last: last ? last.results.find(r => r.pid === id)?.points ?? null : null }; });
  }
  const ck = liveClock(), roster = rosterFor(ck.week), pts = standings(ck.week), lastKey = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === ck.week).sort().pop(), lb = lastKey && LIVE.battles[lastKey];
  return roster.map((p, i) => { const pl = latestPlan(p, ck.planDay, true), hs = heroState(p.uid, ck.week, ck.planDay), st = p.state && p.state.week === ck.week ? p.state : null, lr = lb && (lb.results || []).find(r => r.pid === p.uid);
    return { id: p.uid, me: p.uid === LIVE.uid, name: nameOf(p.uid), color: teamColour(p.uid), banner: bannerOfUid(p.uid) || (st && st.banner) || (pl && pl.banner), cls: (p.uid === LIVE.uid || ck.dayNo > 1) && st ? st.cls : null, lvl: hs.lvl, pts: pts[p.uid] || 0, last: lr ? lr.points : null }; });
}
// boardRows starts in seat order. Use the battle builder’s tie break for both the price and the payout.
function boardRanks(rows = boardRows()) {
  const stats = isLive() && typeof wStandingsStats === "function" ? wStandingsStats(LIVE, liveClock().week) : null;
  const seedKey = isLive() ? liveClock().week : "practice";
  return rankMap(Object.fromEntries(rows.map(r => [r.id, r.pts])), rows.map(r => r.id), stats, seedKey);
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
function campaignStandings(hall, players) {
  const H = Array.isArray(hall) ? hall : ((typeof LIVE === "object" && LIVE && LIVE.config && LIVE.config.hall) || []);
  const by = {};
  const ensure = (pid, name, w) => {
    const e = by[pid] || (by[pid] = { pid, name: name || "A lord", pts: 0, w1: 0, w2: 0, w3: 0, lastWin: 0, lastWar: 0 });
    if (w >= e.lastWar) { e.lastWar = w; if (name) e.name = name; }
    return e;
  };
  H.forEach(h => {
    const w = h.war || 0;
    (h.top || []).slice(0, 3).forEach((t, i) => {
      if (!t || !t.pid) return;
      const e = ensure(t.pid, t.name, w);
      e.pts += WAR_PTS[i] || 0;
      if (i === 0) { e.w1++; if (w >= e.lastWin) e.lastWin = w; }
      else if (i === 1) e.w2++;
      else if (i === 2) e.w3++;
    });
    if (h.bronson && h.bronson.pid) ensure(h.bronson.pid, h.bronson.name, w);
    if (h.summary && Array.isArray(h.summary.rank)) {
      h.summary.rank.forEach(r => { if (r && r.pid) ensure(r.pid, r.name, w); });
    }
  });
  const plMap = players || (!Array.isArray(hall) && typeof LIVE === "object" && LIVE && LIVE.players) || null;
  if (plMap && typeof plMap === "object") {
    Object.entries(plMap).forEach(([uid, p]) => {
      if (!p || p.left || p.pending) return;
      if (!by[uid]) {
        const lbl = (typeof lordLabel === "function" && lordLabel(p)) || p.nick || p.real || "A lord";
        by[uid] = { pid: uid, name: lbl, pts: 0, w1: 0, w2: 0, w3: 0, lastWin: 0, lastWar: 0 };
      }
    });
  }
  return Object.values(by).sort((a, b) => b.pts - a.pts || b.w1 - a.w1 || b.w2 - a.w2 || b.lastWin - a.lastWin || b.lastWar - a.lastWar || (a.pid < b.pid ? -1 : 1));
}
function hallLifetimeStats(hall) {
  const H = Array.isArray(hall) ? hall : ((typeof LIVE === "object" && LIVE && LIVE.config && LIVE.config.hall) || []);
  const by = {};
  const ensure = (pid, name, w) => {
    const e = by[pid] || (by[pid] = {
      pid, name: name || "A lord", wars: 0, matches: 0, pts: 0,
      kills: 0, deaths: 0, assists: 0, ukills: 0, castles: 0,
      dmg: 0, gold: 0, wins: 0, survived: 0, treachery: 0, lastWar: 0,
    });
    if (w >= e.lastWar) { e.lastWar = w; if (name) e.name = name; }
    return e;
  };
  H.forEach(h => {
    const w = h.war || 0;
    const rank = h.summary && Array.isArray(h.summary.rank) ? h.summary.rank : null;
    if (rank && rank.length) {
      const daysLen = (Array.isArray(h.summary.days) && h.summary.days.length) || h.summary.day || 0;
      rank.forEach(r => {
        if (!r || !r.pid) return;
        const e = ensure(r.pid, r.name, w);
        e.wars += 1;
        e.matches += r.matches || (Array.isArray(r.daily) && r.daily.length) || daysLen || 1;
        e.pts += r.pts || 0;
        e.kills += r.kills || 0;
        e.deaths += r.deaths || 0;
        e.assists += r.assists || 0;
        e.ukills += r.ukills || 0;
        e.castles += r.castles || 0;
        e.dmg += (r.dmgH || 0) + (r.dmgU || 0) + (r.dmgC || 0);
        e.gold += r.gold || 0;
        e.wins += r.wins || 0;
        e.survived += r.survived || 0;
        e.treachery += r.treachery || 0;
      });
    } else {
      (h.top || []).forEach(t => { if (t && t.pid) { const e = ensure(t.pid, t.name, w); e.wars += 1; e.pts += t.pts || 0; } });
    }
  });
  return Object.values(by).map(e => {
    const m = Math.max(1, e.matches || e.wars || 1);
    return {
      ...e,
      avgPts: +(e.pts / m).toFixed(1),
      avgKills: +(e.kills / m).toFixed(1),
      avgDeaths: +(e.deaths / m).toFixed(1),
      avgCastles: +(e.castles / m).toFixed(1),
      avgDmg: Math.round(e.dmg / m),
      avgGold: Math.round(e.gold / m),
    };
  }).sort((a, b) => b.pts - a.pts || b.kills - a.kills || b.castles - a.castles || (a.pid < b.pid ? -1 : 1));
}
function campaignKing(hall) {
  const rows = campaignStandings(hall);
  return rows.length && rows[0].pts > 0 ? rows[0].pid : null;
}
function bronsonStandings(hall) {
  const H = Array.isArray(hall) ? hall : ((typeof LIVE === "object" && LIVE && LIVE.config && LIVE.config.hall) || []);
  const by = {};
  H.forEach(h => {
    const b = h && h.bronson;
    if (!b || !b.pid) return;
    const w = h.war || 0;
    const e = by[b.pid] || (by[b.pid] = { pid: b.pid, name: b.name || "A lord", pts: 0, wars: [], lastWar: 0 });
    e.pts += 1;
    if (w) e.wars.push(w);
    if (w >= e.lastWar) { e.lastWar = w; if (b.name) e.name = b.name; }
  });
  return Object.values(by).sort((a, b) => b.pts - a.pts || b.lastWar - a.lastWar || (a.pid < b.pid ? -1 : 1));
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
function pointsGuideHTML() {
  return `<details class="tgtfold"><summary>How points work</summary><ul class="pacts">
    <li><b>Last 3 castles standing:</b> 3 / 2 / 1 pts on Days 1–6 (4th+ score 0) · <b>5 / 3 / 2</b> on Day 7 Finale.</li>
    <li><b>King of the Hill:</b> +${HILL_PTS} pts (+${HILL_PTS_FINALE} on Day 7) for ${HILL_CAPTURE_SECS}s cumulative uncontested capture.</li>
    <li><b>Castles razed:</b> +${CASTLE_SCORE_PTS} pt per enemy castle destroyed (max ${CASTLE_SCORE_CAP}).</li>
    <li><b>Kingslayer (Days 5–7):</b> +${KINGSLAYER_PTS} pts for destroying the 1st-place leader's castle.</li>
    <li><b>Daily contracts:</b> 0 / +1 / +2 pts (+80g / +120g / +160g; +1 pt on Day of Glory).</li>
    <li><b>Betrayal:</b> +1 pt + 1 per prior day allied per knocked-out ally (max ${TREACHERY_CAP}).</li>
  </ul></details>`;
}
function fixedTeamGroupsFor(ids, modeId, nameFn) {
  const mId = modeId || (typeof currentWarModeId === "function" ? currentWarModeId() : "classic");
  const mDef = typeof modeDef === "function" ? modeDef(mId) : null;
  if (!mDef || !mDef.fixedTeams || typeof modeTeams !== "function") return null;
  const teamChoices = isLive() && LIVE && LIVE.players ? Object.fromEntries(Object.entries(LIVE.players).filter(([, p]) => p && p.team).map(([u, p]) => [u, p.team])) : null;
  const defs = modeTeams(ids, mId, teamChoices);
  if (!defs || !defs.length) return null;
  const tCols = typeof teamColsForMode === "function" ? teamColsForMode(mId) : TEAM_COLS;
  const groups = defs.map((t, i) => ({ ...t, ids: t.pids.slice(), col: tCols[i % tCols.length] }));
  if (typeof crestAnimals === "function") crestAnimals(groups);
  const resolveName = pid => {
    if (typeof nameFn === "function") { const v = nameFn(pid); if (v) return v; }
    if (isLive()) return typeof nameOf === "function" ? nameOf(pid) : pid;
    if (pid === "you") return "You";
    const rv = typeof RIVALS !== "undefined" && Array.isArray(RIVALS) ? RIVALS.find(r => r.id === pid) : null;
    return (rv && rv.name) || pid;
  };
  if (typeof allianceTitle === "function") groups.forEach(g => { g.name = allianceTitle(resolveName(g.pids[0])); });
  return groups;
}
function boardSheet() {
  const rows = rankedRows(boardRows(DAY)), n = rows.length, low = Math.max(1, Math.round(n * .3));
  const anyPts = rows.some(r => r.pts > 0), bty = bountyMap();
  const me = rows.findIndex(r => r.me), catchUp = anyPts && isLive() && me > -1 ? catchUpGold(n, n - 1 - me) : 0, bron = weekBronson(rows);
  const rawIds = boardRows(DAY).map(r => r.id);
  const tGroups = fixedTeamGroupsFor(rawIds);
  if (tGroups) {
    const byId = Object.fromEntries(rows.map(r => [r.id, r]));
    const ord = k => k + (k === 1 ? "st" : k === 2 ? "nd" : k === 3 ? "rd" : "th");
    const teamCards = tGroups.map(g => {
      const mems = g.pids.map(id => byId[id]).filter(Boolean).sort((a, b) => b.pts - a.pts);
      const pts = mems.reduce((s, r) => s + (r.pts || 0), 0);
      const last = mems.some(r => r.last != null) ? mems.reduce((s, r) => s + (r.last || 0), 0) : null;
      const mine = mems.some(r => r.me);
      return { ...g, mems, pts, last, mine };
    }).sort((a, b) => b.pts - a.pts);
    return head(null, "Team Leaderboard", `${isLive() ? "Week standings" : "Practice standings"} · day ${DAY} of 7`) + `<div class="body bdbody">
      ${teamCards.map((t, ti) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
        <div class="tgrp-hd"><span class="ord">${ord(ti + 1)}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}</b><small>${t.mems.length} lords${t.mine ? " · Your team" : ""}</small></div><span class="pts">${t.pts}<small>pts${t.last != null ? ` (+${t.last})` : ""}</small></span></div>
        <div class="tgrp-mems">${t.mems.map(r => `<div class="bd2${r.me ? " me" : ""}"><span class="ord">·</span><img class="bmini" alt="" src="${bannerURL(r.banner, r.color, 48, 64)}"><span class="bdn"><b>${esc(r.name)}</b>${r.cls ? `<small>${CLASSES[r.cls].name}</small>` : ""}</span><span class="lv">Lv ${r.lvl}</span><span class="pts">${r.pts}${r.last != null ? `<small>+${r.last}</small>` : ""}</span></div>`).join("")}</div>
      </div>`).join("")}
      ${pointsGuideHTML()}</div>`;
  }
  return head(null, "Leaderboard", `${isLive() ? "Week standings" : "Practice standings"} · day ${DAY} of 7`) + `<div class="body bdbody">
    <div class="bdhead"><span></span><span></span><span>Lord</span><span>Lv</span><span>Pts</span></div>
    ${rows.map((r, i) => `<div class="bd2${r.me ? " me" : ""}"><span class="ord">${i + 1}</span><img class="bmini" alt="" src="${bannerURL(r.banner, r.color, 48, 64)}"><span class="bdn"><b>${esc(r.name)}${lordTagsHTML(r.id, { bronson: bron })}</b>${r.cls ? `<small>${CLASSES[r.cls].name}</small>` : ""}${bty[r.id] ? `<i class="tag bty" title="Keep bounty (1/3rd for their hero)">♛ ${bty[r.id]}g</i>` : ""}${anyPts && i >= n - low && n > 3 ? `<i class="tag cat" title="Earns catch-up gold">◈</i>` : ""}</span><span class="lv">${r.lvl}</span><span class="pts">${r.pts}${r.last != null ? `<small>+${r.last}</small>` : ""}</span></div>`).join("")}
    <p class="muted bdfoot"><b class="bounty">♛</b> bounty · <b class="catch">◈</b> catch-up gold${catchUp ? ` (+${catchUp}g)` : ""}</p>
    ${pointsGuideHTML()}</div>`;
}
function latestBattleKey() { return Object.keys(LIVE.battles || {}).sort().pop() || null; }
const signedGold = g => (g >= 0 ? "+" : "") + g;
let LASTP = null, reportBack = null;
function reportData(id) {
  if (id === "practice") return LASTP;
  const b = LIVE.battles && LIVE.battles[id]; return b ? { id, day: b.day, results: b.results || [], ultTimes: b.ultTimes, gain: b.gain || {}, xp: b.xp || {}, gold: b.gold || {}, goldBreak: b.goldBreak || null, team: !!b.team, week: b.week, rapiers: b.rapiers, santaKill: b.santaKill || null, awards: b.awards || null, wagers: b.wagers || null, bountiesClaimed: b.bountiesClaimed || null, plans: endOfDayBuilds(b) } : null;
}
function ultimateReplayButton(day, pid, time, name) {
  if (!Number.isFinite(time)) return "";
  const label = ultimateTimeLabel(time), title = name || "Ultimate";
  return `<button class="ult-watch" data-act="rult" data-v="${esc(day)}" data-k="${esc(pid)}" aria-label="Watch ${esc(title)} at ${label}">
    <img alt="" src="icons/ui/ultimate.webp"><b>${esc(title)}</b><time>${label}</time><span>▶ Watch</span>
  </button>`;
}
function reportUltimate(d, pid) {
  const time = d.ultTimes?.[pid];
  if (!Number.isFinite(time)) return "";
  const skill = heroKit(d.plans?.find(p => p.pid === pid)).find(s => s.ult);
  return ultimateReplayButton(d.id, pid, time, skill?.name);
}
function wagersHTML(wagers, nm) {
  if (!Array.isArray(wagers) || !wagers.length) return "";
  const sorted = wagers.slice().sort((a, b) => Number(b.won) - Number(a.won) || (b.payout || 0) - (a.payout || 0));
  return `<div class="sec"><h3>Tavern payouts</h3><div class="tv-payouts">${sorted.map(w => {
    const mk = (typeof BET_MARKETS !== "undefined" && BET_MARKETS[w.market]) ? BET_MARKETS[w.market].short : w.market;
    return `<div class="tv-pitem ${w.won ? "won" : "lost"}"><span><b>${esc(nm(w.bettor))}</b> on <b>${esc(nm(w.target))}</b> <small class="muted">(${esc(mk)} · ${w.stake}g @ ${betOddsLabel(w.odds)})</small></span><span class="tv-res">${w.won ? `WON +${w.payout}g` : `−${w.stake}g`}</span></div>`;
  }).join("")}</div></div>`;
}
function bountiesClaimedHTML(claimed, nm) {
  if (!Array.isArray(claimed) || !claimed.length) return "";
  const sorted = claimed.slice().sort((a, b) => (b.gold || 0) - (a.gold || 0));
  return `<div class="sec"><h3>Wanted bounties claimed</h3><div class="tv-payouts">${sorted.map(c =>
    `<div class="tv-pitem won"><span>🎯 <b>${esc(nm(c.by))}</b> razed <b>${esc(nm(c.target))}</b>'s keep</span><span class="tv-res">+${c.gold}g</span></div>`
  ).join("")}</div></div>`;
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
  const tGroups = fixedTeamGroupsFor(ids, d.modeId);
  if (tGroups) {
    const teamRows = tGroups.map(g => {
      const total = g.pids.reduce((s, id) => s + (pts[id] || 0), 0);
      return { ...g, total, mine: g.pids.includes(me) };
    }).sort((a, b) => b.total - a.total);
    return `<div class="sec"><h3>Team standings</h3>${teamRows.map((t, i) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
      <div class="tgrp-hd"><span class="ord">${i + 1}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}</b></div><span class="pts">${t.total}<small>pts</small></span></div>
      <div class="tgrp-mems">${t.pids.slice().sort((a, b) => (pts[b] || 0) - (pts[a] || 0)).map(id => `<div class="wrow${id === me ? " me" : ""}"><span class="rk">·</span>${crestMark(id, col(id))}<span class="rn"><b>${esc(nm(id))}</b></span><span class="pts">${pts[id] || 0}<small>pts</small></span></div>`).join("")}</div>
    </div>`).join("")}</div>`;
  }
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
  const multNote = d.day === 7
    ? `<p class="twistnote"><b>Day 7 Finale:</b> Top 3 placement paid 5 / 3 / 2, King of the Hill paid +${HILL_PTS_FINALE}, and Kingslayer paid +${KINGSLAYER_PTS}.</p>`
    : d.day >= KINGSLAYER_FROM_DAY
      ? `<p class="twistnote"><b>Kingslayer active:</b> Destroying the 1st-place leader's castle paid +${KINGSLAYER_PTS} bonus points on Day ${d.day}.</p>`
      : "";
  return head(null, `Day ${d.day} report`, d.team ? "Allies won the Daily Siege together" : "The battle has been fought") + `<div class="body">
    ${dayChips(id, d)}
    ${mine ? `<div class="rhead"><div class="rsum"><b>${mine.place === 1 ? (d.team ? "Victory, together" : "Victory") : ord(mine.place) + " of " + d.results.length}</b><span>${mine.points} pt${mine.points === 1 ? "" : "s"} · <i class="coin"></i> ${signedGold(d.gold[me] ?? mine.gold ?? 0)}g${gain ? ` · +${gain} lvl` : ""}</span></div>` : `<div class="rhead"><p class="muted">You weren't in this battle.</p>`}<div class="rbtns"><button class="btn wax" data-act="rwatch" data-v="${id}">Watch</button><button class="btn wood" data-act="rreelm" data-v="${id}">Highlights</button><button class="btn small wide" data-act="rshare" data-v="${id}">Share the day</button></div></div>
    ${reportUltimate(d, me)}
    ${multNote}
    ${boardHTML(d, sorted, me, nm)}
    ${weekHTML(d, me, nm)}
    ${bountiesClaimedHTML(d.bountiesClaimed, nm)}
    ${wagersHTML(d.wagers, nm)}
    ${awardsHTML(d.awards, nm)}
    ${pointsGuideHTML()}</div>`;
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
  const castles = (p && p.castles) || 0;
  const climb = (p && p.climb) || 0;
  const kingslayer = (p && p.kingslayer) || 0;
  const place = p && p.place != null ? p.place : Math.max(0, (r.points || 0) - contract - betray - hill - castles - climb - kingslayer);
  const placeLbl = r.place === 1 ? "last castle standing" : r.place === 2 ? "2nd castle standing" : r.place === 3 ? "3rd castle standing" : "placement";
  if (place) out.push(`+${place} ${placeLbl}`);
  if (castles) out.push(`+${castles} castle${castles === 1 ? "" : "s"} razed`);
  if (climb) out.push(`+${climb} climb bonus`);
  if (kingslayer) out.push(`+${kingslayer} kingslayer`);
  if (hill) out.push(`+${hill} king of hill`);
  if (contract) out.push(`+${contract} contract`);
  if (betray) out.push(`+${betray} betrayal`);
  return out;
}
function ptsBreakHTML(r, cls = "pbreak") {
  const parts = ptsParts(r), tot = r ? (r.points || 0) : 0;
  if (!parts.length) return "";
  return `<div class="${cls}"><b>+${tot} pts:</b> ${parts.join(", ")}</div>`;
}
function goldParts(gb) {
  if (!gb || typeof gb !== "object") return [];
  const out = [], add = (k, lbl) => { const v = gb[k]; if (v) out.push(`${signedGold(v)} ${lbl}`); };
  add("heroes", "heroes");
  add("castles", "castles");
  add("bounty", "bounties");
  add("castleBounty", "wanted bounty");
  add("teamBounty", "team bounty");
  add("units", "units");
  add("hill", "hill");
  add("santa", "Santa");
  add("contract", "contract");
  add("betray", "betrayal");
  add("bets", "bets");
  return out;
}
function goldBreakHTML(gb, total, cls = "gbreak") {
  const parts = goldParts(gb);
  if (!parts.length) return "";
  const tot = total != null ? total : Object.values(gb).reduce((a, b) => a + (b || 0), 0);
  return `<div class="${cls}"><b>${signedGold(tot)}g:</b> ${parts.join(", ")}</div>`;
}
function boardHTML(d, sorted, me, nm) {
  const ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"), num = v => v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v), has = sorted.some(r => r.dmg != null);
  const col = pid => isLive() ? teamColour(pid) : pid === "you" ? MY_COLOR : ((RIVALS.find(x => x.id === pid) || {}).color || "#b8322a");
  const open = sheet.rkit || {}, all = sorted.every(r => open[r.pid]);
  const card = r => { const medal = r.place <= 3 ? `<span class="rk-c r${r.place}">${ord(r.place)}${rankCrownSVG(r.place)}</span>` : ord(r.place), pl = d.plans && d.plans.find(p => p.pid === r.pid), kit = pl ? heroKit(pl) : [], ns = kit.filter(x => !x.item).length, ni = kit.length - ns;
    const chips = [r.deaths != null ? `⚔ Hero ${r.kills || 0}/${r.deaths}/${r.assists || 0}` : `⚔ Hero ${r.kills || 0}`, `☠ Units ${r.ukills || 0}`, `♜ ${r.castles || 0}`].concat(r.dmg != null ? [`💥 ${num(r.dmg)}`] : [], d.gain[r.pid] ? [`+${d.gain[r.pid]} lvl`] : [], d.gold[r.pid] != null ? [`<i class="coin"></i>${signedGold(d.gold[r.pid])}g`] : [], pl?.items.includes("rapier") ? ["Rapier"] : [], d.santaKill && d.santaKill.pid === r.pid ? ["Santa"] : []);
    const tag = d.plans ? "button" : "div";
    return `<div class="rcard${open[r.pid] && kit.length ? " open" : ""}${r.pid === me ? " me" : ""}"><${tag}${d.plans ? ` data-act="rinsp" data-v="${r.pid}"` : ""} class="rrow hs${r.pid === me ? " me" : ""}${d.plans ? " tap" : ""}"><span class="rk">${medal}</span>${r.cls ? `<img class="rhero" alt="" src="${spriteURL("c-" + r.cls, col(r.pid))}">` : "<span></span>"}${crestMark(r.pid, col(r.pid), "bcrest", pl && pl.banner)}<span class="rn"><b>${esc(nm(r.pid))}${lordTagsHTML(r.pid)}</b></span><span class="pts">${r.points}<small>pts</small></span><span class="rc">${chips.map(c => `<em${c.includes('class="coin"') ? ' class="goldchip"' : ""}>${c}</em>`).join("")}</span>${ptsBreakHTML(r)}${goldBreakHTML(d.goldBreak && d.goldBreak[r.pid], d.gold && d.gold[r.pid])}</${tag}>
      ${kit.length ? `<button class="kitbtn${open[r.pid] ? " on" : ""}" data-act="rkit" data-v="${r.pid}" aria-expanded="${!!open[r.pid]}">${open[r.pid] ? "▴" : "▾"} Build</button>` : ""}
      ${open[r.pid] && kit.length ? `<div class="kitwrap">${reportUltimate(d, r.pid)}<small class="muted">${ns} skill${ns === 1 ? "" : "s"} · ${ni} item${ni === 1 ? "" : "s"}</small>${heroKitTiles(pl, r.pid)}</div>` : ""}</div>`; };
  const tGroups = fixedTeamGroupsFor(isLive() && d.week ? rosterFor(d.week).map(p => p.uid) : sorted.map(r => r.pid), d.modeId);
  if (tGroups) {
    const byPid = Object.fromEntries(sorted.map(r => [r.pid, r]));
    const teams = tGroups.map(g => {
      const mems = g.pids.map(id => byPid[id]).filter(Boolean).sort((a, b) => (b.points || 0) - (a.points || 0) || a.place - b.place);
      const totPts = mems.reduce((s, r) => s + (r.points || 0), 0);
      const totKills = mems.reduce((s, r) => s + (r.kills || 0), 0);
      const totUkills = mems.reduce((s, r) => s + (r.ukills || 0), 0);
      const totCastles = mems.reduce((s, r) => s + (r.castles || 0), 0);
      const totDmg = mems.reduce((s, r) => s + (r.dmg || 0), 0);
      const totCx = mems.reduce((s, r) => s + ((r.contract || (r.pts && r.pts.contract)) ? 1 : 0), 0);
      const totHill = mems.reduce((s, r) => s + (r.hill || 0), 0);
      return { ...g, mems, totPts, totKills, totUkills, totCastles, totDmg, totCx, totHill, mine: g.pids.includes(me) };
    }).filter(t => t.mems.length).sort((a, b) => b.totPts - a.totPts || b.totCastles - a.totCastles);
    return `<div class="sec tight">${d.plans ? `<div class="rtools"><button class="btn small" data-act="rkit" data-v="*">${all ? "Hide all builds" : "Show all builds"}</button></div>` : ""}
      ${teams.map((t, ti) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
        <div class="tgrp-hd"><span class="ord">${ord(ti + 1)}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}${ti === 0 ? ` <span class="tgrp-win">Victory</span>` : ""}</b><div class="tgrp-stats"><span>⚔ ${t.totKills}</span><span>☠ ${t.totUkills}</span><span>♜ ${t.totCastles}</span>${t.totCx ? `<span>📜 ${t.totCx}</span>` : ""}${t.totHill ? `<span>⛰ Hill</span>` : ""}${has ? `<span>💥 ${num(t.totDmg)}</span>` : ""}</div></div><span class="pts">${t.totPts}<small>pts</small></span></div>
        <div class="tgrp-mems">${t.mems.map(card).join("")}</div>
      </div>`).join("")}
      <p class="muted legend">⚔ ${has ? "Hero K/D/A" : "Hero kills"} · ☠ Unit kills · ♜ Castles · 📜 Contracts${has ? " · 💥 Damage" : ""}</p></div>`;
  }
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
function packedItemHTML(k) {
  if (!ITEMS[k]) return "";
  return `<div class="insp" data-packed="${esc(k)}"><div class="irow ab"><img alt="" src="${itemURL(k)}"><span><b>Backpack · ${esc(ITEMS[k].name)}</b><small class="muted">Inactive. Equips automatically when a slot opens.</small></span></div></div>`;
}
// A lord's net worth: the gold their plan has put into soldiers (with training), hero items, castle tiers, gear, traps, towers and walls
function planWorth(pl) {
  if (!pl) return 0; let g = 0; const pcs = pl.pieces || [];
  pcs.forEach(pc => { if (pc.kind === "unit" && UNITS[pc.type]) { if (pc.merc) { g += pc.bid || 0; return; } g += UNITS[pc.type].cost; }
    else if (pc.kind === "trap") g += pc.type === "tower" ? towerSpent(pc.tk && UNITS[pc.tk] ? pc.tk : "tower") : ((TRAPS[pc.type] || {}).cost || 0);
    else if (pc.kind === "wall") g += WALL_COST; });
  g += unitUpSpent(pl.unitUp);
  (pl.items || []).forEach(k => { if (ITEMS[k]) g += itemCost(k); });
  if (ITEMS[pl.rapierPack]) g += itemCost(pl.rapierPack);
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
    ${open ? `<div class="ktip"><img alt="" src="${open.img}"><div><b>${esc(open.name)}</b><small>${esc(open.sub)}</small><p>${esc(open.desc)}</p></div></div>` : ""}${packedItemHTML(pl.rapierPack)}`;
}
function lordSheet(d, pid, nm) {
  const pl = d.plans.find(p => p.pid === pid), me = isLive() ? LIVE.uid : "you", C = CLASSES[pl.cls] || CLASSES.warrior, rk = pl.ranks || {}, gear = pl.gear || {}, def = pl.defences || {};
  const pips = (n, m) => `<span class="pips sm">${Array.from({ length: m }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("")}</span>`;
  const abil = [...C.abilities.map(a => [a.key, a.name, a.desc, 4]), ["ult", C.ult.name, C.ult.desc, 3]];
  const art = k => { const f = typeof ART_FILES !== "undefined" && ART_FILES[pl.cls + "_" + k]; return f ? `icons/${f}.webp` : ""; };
  const units = (pl.pieces || []).filter(pc => pc.kind === "unit"), walls = (pl.pieces || []).filter(pc => pc.kind === "wall").length, traps = (pl.pieces || []).filter(pc => pc.kind === "trap").length;
  const grp = {}; units.forEach(u => { grp[u.type] = (grp[u.type] || 0) + 1; });
  const gearRows = [["weapon", "Weapon"], ["armour", "Armour"], ["charm", "Charm"]].map(([k, l]) => `<div class="irow"><span>${l}</span><b>${gear[k] ? esc(GEAR[k][gear[k] - 1].name) : "None"}</b>${pips(gear[k] || 0, 3)}</div>`).join("")
    + [["traps", "Traps", 3], ["tower", "Tower", 2]].map(([k, l, m]) => `<div class="irow"><span>${l}</span><b>${def[k] && DEFENCES[k][def[k] - 1] ? esc(DEFENCES[k][def[k] - 1].name) : "None"}</b>${pips(def[k] || 0, m)}</div>`).join("");
  return head(`icons/ui/hero_${pl.cls}.webp`, nm(pid), `${C.name} · level ${pl.level} · ${tierName(pl.castleTier || 1)}`) + `<div class="body insp">
    <button class="btn small" data-act="rinspx">← Scoreboard</button>
    ${reportUltimate(d, pid)}
    <div class="sec"><h3>This battle</h3>${worthStatsHTML(planWorth(pl), dmgSplit(d.results.find(r => r.pid === pid)))}</div>
    <div class="sec"><h3>Hero abilities</h3>${pl.tree ? heroKit(pl).filter(x => !x.item).map(x => `<div class="irow ab"><img alt="" src="${x.img}"><span><b>${esc(x.name)}</b><small class="muted">${esc(x.desc)}</small></span><small>${esc(x.sub)}</small></div>`).join("") || `<p class="muted">No skills learned.</p>` : abil.map(([k, n, ds, m]) => `<div class="irow ab">${art(k) ? `<img alt="" src="${art(k)}">` : ""}<span><b>${esc(n)}</b><small class="muted">${esc(ds)}</small></span>${pips(rk[k] || 0, m)}</div>`).join("")}${pl.tree ? "" : `<div class="irow ab"><span><b>Vigour</b><small class="muted">+2% health and damage per rank</small></span>${pips(rk.a4 || 0, 6)}</div>`}</div>
    <div class="sec"><h3>Items</h3>${(pl.items || []).length ? `<div class="islots tiny">${pl.items.map(k => ITEMS[k] ? `<div class="islot" title="${esc(ITEMS[k].name)}"><img alt="" src="${itemURL(k)}"><small>${esc(ITEMS[k].name)}</small></div>` : "").join("")}</div>` : `<p class="muted">No items.</p>`}${packedItemHTML(pl.rapierPack)}</div>
    <div class="sec"><h3>Upgrades</h3>${pl.pieces && pl.pieces.some(pc => pc.kind === "trap") || !def.traps && !def.tower ? upgradesListHTML(pl) : gearRows}</div>
    <div class="sec"><h3>Army</h3>${Object.keys(grp).length ? Object.entries(grp).map(([t, n]) => `<div class="irow ab"><img alt="" src="${spriteURL(t)}"><span><b>${n > 1 ? n + " × " : ""}${UNITS[t] ? UNITS[t].name : t}</b></span>${pips(unitUpTier(pl.unitUp, t), 2)}</div>`).join("") : `<p class="muted">No soldiers.</p>`}<p class="muted">${walls} wall${walls === 1 ? "" : "s"} · ${traps} trap${traps === 1 ? "" : "s"} placed</p></div>
  </div>`;
}
// Use the same routes on the title and map. The first action follows the current membership.
function warEntry(title) {
  if (!LIVE.config) return window.DS && !DS.user ? ["Sign in", "Join or host a friends war"] : ["Join or create a war", "Use an invite or start a group"];
  const me = LIVE.players?.[LIVE.uid], war = "War " + (LIVE.config.war || 1);
  if (lobbyOpen(LIVE.config)) return [!me ? "Register for war" : me.pending ? "Finish registering" : "Muster Hall", war + " · Registration open"];
  const ck = liveClock(), roster = rosterFor(ck.week);
  if (roster.some(p => p.uid === LIVE.uid)) {
    const nm = LIVE.config.name ? `Current war - ${LIVE.config.name}` : (title || !isLive() ? "Continue war" : "Current war");
    return [nm, title || !isLive() ? war + " · Day " + ck.dayNo + " of 7" : "Players, invites and war settings"];
  }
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
  if (sheet.tab === "test") {
    const pMode = typeof practiceModeId === "function" ? practiceModeId() : "classic";
    const pMap = typeof practiceMapId === "function" ? practiceMapId() : "classic";
    const modeOpts = typeof MODE_IDS !== "undefined" ? MODE_IDS.map(id => `<option value="${esc(id)}"${id === pMode ? " selected" : ""}>${esc(MODE_DEFS[id].name)}</option>`).join("") : "";
    const mapOpts = typeof mapsForMode === "function" ? mapsForMode(pMode).map(id => `<option value="${esc(id)}"${id === pMap ? " selected" : ""}>${esc(mapDef(id).name)}</option>`).join("") : "";
    return head(null, "Practice", `Against bots · Day ${gameMode === "practice" ? DAY : practiceDay()} of 7`) + `<div class="body">
    <div class="menu3">
      <button class="btn wax big" data-act="testgo">Continue</button>
      <button class="btn wood big" data-act="pvstart">Preview first run</button>
      <button class="btn ${c ? "wax" : ""} small" data-act="newgame">${c ? "Tap again: restart practice" : "Restart practice from Day 1"}</button>
    </div>
    ${modeOpts ? `<div class="sec"><h3>Mode &amp; Map</h3>
      <label class="warfield"><span>War mode</span><select data-act="pracmode">${modeOpts}</select></label>
      <p class="muted">${esc(modeDef(pMode).desc)}</p>
      <label class="warfield"><span>Battlefield map</span><select data-act="pracmap">${mapOpts}</select></label>
      <p class="muted">${esc(mapDef(pMap).desc)}</p>
    </div>` : ""}
    <div class="sec"><h3>Testing tools</h3><div class="row"><button class="btn small" data-act="testnext">Skip to the next day</button><button class="btn small" data-act="lab">Balance lab</button><button class="btn small" data-act="reset">Reset setup</button></div></div>
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
  }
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
  const keys = typeof enabledClasses === "function" ? enabledClasses() : Object.keys(CLASSES);
  return head(null, "Spell book", "Every ability and its recharge") + `<div class="body">${keys.map(ck => { const c = CLASSES[ck]; return `<div class="sec"><h3>${c.name}</h3><div class="spellrow">${[...c.abilities.map(a => [a.key, a.name, a.desc]), ["ult", c.ult.name, c.ult.desc]].map(([k, n, d]) => `<div class="spell"><img alt="" src="${spellURL(ck + "_" + k, 64)}"><b>${esc(n)}</b><small>${PASSIVE[ck] === k ? "Passive" : (COOLDOWN[ck][k] * BAL.cd).toFixed(0) + "s recharge"}</small><span>${esc(d)}</span></div>`).join("")}</div></div>`; }).join("")}</div>`;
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
  paladin: { a1: r => [["Heal / Smite", `${ext([55, 85, 115], r)} within 2.5 tiles`]], a2: r => [["Hammer", `${ext([60, 95, 130], r)} pure holy damage`]], a3: r => [["Shield", `${ext([90, 140, 190], r)} for 5s`]], ult: () => [["Effect", "Eruption of Holy Fire, Judgment from Above, or Divine Sanctuary"]] },
  necromancer: { a1: r => [["Bolt", `${ext([35, 55, 75], r)} magic damage; raises skeleton`]], a2: r => [["Wave", `${ext([50, 80, 110], r)} + 1.2s silence`]], a3: r => [["Cloud", `${ext([18, 28, 38], r)} DPS + armour shred`]], ult: () => [["Effect", "Army of the Damned, Haunting Legion, or Abomination Form"]] },
};
function champNow(gear) { const g = gear || S.gear, b = CHAMP[S.cls]; return { hp: Math.round(b.hp * (1 + .08 * (level() - 1)) * vigMul(S.ranks.a4)), atk: Math.round(b.atk * (1 + .06 * (level() - 1)) * vigMul(S.ranks.a4)) }; }
const abbr = n => (n.includes(" ") ? n.split(" ").map(w => w[0]).join("").slice(0, 2) : n.slice(0, 2));
function abilLines(k, r) {
  if (!r) return null;
  if (k === "a4") return [["Health", `+${Math.round(VIG_PER * 100 * r)}%`], ["Damage", `+${Math.round(VIG_PER * 100 * r)}%`]];
  const st = { ...champNow(), pick: S.picks[k] }, lines = ABIL_STATS[S.cls][k](r, st);
  if (PASSIVE[S.cls] !== k) lines.push(["Recharge", `${(COOLDOWN[S.cls][k] * BAL.cd * (1 - .1 * (r - 1)) * (S.gear.charm >= 2 ? CHARM_CD : 1)).toFixed(1)}s`]);
  return lines;
}

const PATCHES = [
  { v: "v1.56.2 · Armoury Traps Upgrade", date: "2027-01-01", size: "small",
    items: [
      "Replaced the Castle Walls / Bastion upgrade in Base → Armoury with a 3-tier Traps upgrade (Barbed Mechanisms 160g, Tempered Triggers 260g, Masterwork Traps 360g) unlocked at Castle, Fortress, and Citadel.",
      "Each Traps tier scales ground trap damage (+30% / +60% / +90%), extends Snare root duration (+0.5s per tier), and extends Sand Pit hold duration (+2s per tier).",
    ] },
  { v: "v1.56.1 · Item Economy, Alliances, Ritual HUD & Fixes", date: "2027-01-01", size: "small",
    items: [
      "Reduced Tier 2, Tier 3, and Tier 4 shop item prices by 10% (Daedalus down to 1,540g, Divine Rapier unchanged) and trimmed their stats and effects by 10% so late-game items fit alongside a full base and army.",
      "Unified alliance names across team and FFA modes so alliances always show as Alliance of the lead player's name (removing animal house titles) across muster screens, hill overlays, leaderboards, battle recaps, share cards, and war results.",
      "Replaced the top-bar Ultimate chip with a Weekly Ritual blood-chalice icon that shows whether your once-per-war ritual is available, active tonight, or used, and opens Rituals on tap.",
      "Changed the mobile push notification badge icon to a flag on a hill.",
      "Sorted fixed-team target lists so enemies appear at the top and allies sit at the bottom, and fixed the Alliances header to show teammates in team modes.",
      "Fixed group switching (Open group loading/race fix), live-enabled Save changes when renaming a group or battlefront in War Setup, fixed the Current war and War settings close button, cleaned up duplicate Watch Live banners, moved Orders tab notification dots to tab corners so tabs never clip on phones, and fixed 4-player team crowning podium alignment.",
      "Added a direct server fast-path for auto-advance battles so single-player and last-to-seal matches start within 1–2 seconds.",
    ] },
  { v: "v1.56 · Parallel Battlefronts, Hall of Fame Stats & Balance", date: "2026-12-31", size: "large",
    sections: [["Groups & Parallel Battlefronts", [
      "Hosts can now name war groups during creation or in War Setup, and spin up multiple parallel battlefronts inside the same group (for example running a Classic FFA and a Two Sides war at the same time) with shared members and a unified Hall of Fame.",
      "Hall of Fame now lists all players even at 0 points and includes a Lifetime Stats table with a Totals / Avg per match toggle (hero K/D, castles razed, total damage, wars/matches, and points).",
    ]], ["Items & Hero Balance", [
      "Rebranded Stormcaller's Edge to Necrotic Blade (+10 attack, +15% passive attack speed, and 80% healing reduction for 3s on hit).",
      "Orb of Poison now also cuts target healing by 40% for its 3s duration (non-stackable with Necrotic Blade or Poisoned Blades; highest cut applies).",
      "Updated all item descriptions to clearly state whether effects are stackable or non-stackable with similar items.",
      "Restricted large AoE hero army buffs, shields, totems, and healing ultimates (Command Banner, Fortress Wall, Grounding/Ward/Titan Totems, Spirit Link, Arcane Siphon, Frost Armor, Time Warp, Aura of Devotion, Consecration, Eruption of Holy Fire, Divine Sanctuary) to the caster's own units so Two Sides and alliances stay balanced.",
    ]], ["Team Scoreboards, Map & Fixes", [
      "Fixed a critical bug where the server ignored players' chosen teams in Two Sides / fixed-team modes, placing castles on the wrong side and leaving units at old coordinates.",
      "Team matches now show Team Victory and the whole winning team as victors in daily recaps, war results, and the crowning ceremony, with team-coloured outlines and a more compact layout.",
      "Two Sides attack indicator arrows now follow the lane chosen by the player, and Two Sides territory banners sit on both sides of each lane path at the 1/3rd mark.",
      "Removed the flashing pulse on the Tavern button and added mercenary sprites to the Daily Noticeboard mercenary notice.",
    ]]] },
  { v: "v1.55.2 · Ultimate After-Effect Animations", date: "2026-12-31", size: "small",
    items: [
      "Upgraded all lingering ultimate zone animations into layered under-unit ground effects and over-unit aerial effects: Blizzard (snowdrifts, frost crystals, wind ribbons, and driving diagonal snowstorm), Meteor Strike burning ground (charred molten crater, flames, embers, and smoke), Chrono-Storm (vortex shadow, hovering storm cloud, and lightning strikes), Deadly Cloud / Plague Cloud / Caltrop Bomb (bubbling toxic pools, billowing miasma, and glinting spikes), Time Warp (arcane clock face with backwards-sweeping hands), Fortress Wall & Divine Sanctuary (3D protective domes with curved ribs and shimmer), and Judgment Crater / Consecration (blazing golden fissures and holy embers).",
      "Added lingering hero ultimate auras for Avatar of War, Eruption of Holy Fire, Abomination Form, Rallying Charge, and Blade Fury, plus upgraded animations for Dragon-Slayer Shot, Abomination's expiry plague blast, and Totem of the Titan's stun pulses.",
    ] },
  { v: "v1.55.1 · Bounty Board, Balance & Sorting", date: "2026-12-30", size: "small",
    items: [
      "Added the anonymous Castle Bounty Board in Jared's Tavern: pay gold upfront (non-refundable, 50g–500g) to place a bounty on a rival's castle for the next planning phase. Bounties cut First Knocked Out betting odds, pin Wanted Posters onto wanted lords during the pre-battle presentation whenever added or raised, pay the full pot to whoever razes the castle (broken out as wanted bounty in end-of-match gold breakdowns), and carry over and accumulate if the castle survives.",
      "Rebalanced hero base skills: Ranger Piercing Shot cooldown 10s (was 8s) and 40/70/100 base damage; Warrior Ground Slam 30/60/90 base damage; Shaman Healing Wave 45/70/95 base heal (tooltip aligned to its 2-tile range); Rogue Flicker Strike adds 20/35/50 flat base damage; Mage Teleport shield increased to 15/22.5/30% max health, now works after your castle falls, and blasts nearby enemies for 35/65/95 + attack ×0.4 magic damage on departure.",
      "Improved bot loadouts: bots now prefer class-matched items and unit compositions (70/30 smart mix), avoid redundant block/crit items, promote a field soldier to Captain, and equip a synergistic Captain item from Day 3 onward.",
      "Toned down Frost Mage (Frost Nova 11s cooldown and 65/95/125/155 damage, Shatter +10/18%, Ice Barrier 12/20% self and 6/10% ally shield, Blizzard 7s and 52 + 0.4× attack DPS) and Rogue in 1v1s (removed legacy 12% innate lifesteal, Riposte attack-speed slow 20%, Blade Fury 3s, 6 strikes, 1.25× attack).",
      "Buffed under-performing trees: Necromancer skeletons and Haunting Legion spirits now scale +6% HP/ATK per hero level and Plaguebearer DoTs were bumped; Tactician Command Banner recharges in 13s and buffs damage against all enemies inside it (Rallying Charge grants a 22% shield and +50% attack to the Warrior too); Shadow Rogue Smoke Bomb grants a 15% shield on a 13s cooldown, Vanish heals 10% max health on kill, and Ambush and Caltrop Bomb damage were increased.",
      "Rebalanced Weekly Rituals: trimmed Warhorn of Fury (+15% move speed, +10% attack speed) and Arcane Surge (+15% hero health, 20% faster cooldowns); buffed Undying Resolve (+30% damage and 20% damage reduction below half health) and Siegebreaker (+50% structure damage and 20% less damage taken from castles and towers).",
      "Tuned Armoury Charms: Hare's Foot +10% move speed (was +15%), Sage's Amulet 10% shorter cooldowns (was 20%), and Phoenix Feather 35% faster respawn (was 50%).",
      "Sorted units by castle tier then price in Recruit and Upgrades, and sorted items by tier and price in the Captain shop and Balance Portal.",
      "Added a Bronson Hall of Fame: finishing a war with the BRONSON title awards 1 Bronson point, tracked across wars in Hall of Fame and the Muster Hall.",
    ] },
  { v: "v1.55 · Custom Maps & War Modes", date: "2026-12-30", size: "large",
    sections: [["Battlefield Maps", [
      "Added host Map Selection in War Setup (locked when registration closes) and a Mode & Map picker in Practice.",
      "Added five new maps scaling from 2 to 12 players: Timberwall (dense forest walls between neighbours), Three Trails (dense cluttered honeycomb forest with three grass pathways per base, 3-way glade forks, and no Hill), Linear Ladder (vertical canyon ladder with no Hill), Two Sides (locked to Two Sides mode: evenly aligned West and East castles with rectangular deployment zones and thick horizontal forest dividers forming Top, Mid, and Bottom lanes), and Figure-8 (Golden Hour Alpine Peak mountain plateau and lower pine valley joined by stone stairs, with strict cliff/stair bounds and two independently claimable Hills).",
    ]], ["Ranked Climb Mode", [
      "Added Ranked Climb mode with its own map pool (Linear Ladder, Figure-8, Classic Ring, Timberwall, and Three Trails).",
      "Castles reorder daily by standings rank with automatic army, wall, and trap remapping.",
      "Added escalating Climb bonus points (+2 for the 1st higher-ranked castle razed, +4 for the 2nd, +6 for the 3rd in the same battle), active exclusively in Ranked Climb.",
    ]], ["Team & Asymmetric Modes", [
      "Added locked-alliance modes (no betrayal, teams stay intact on Day 7): Teams of 2, Teams of 3, Two Sides (locked West vs East 3-lane mode with a standalone Combat Lane choice at the top of Strategy and lane-locked marching/fighting), and Rich vs Poor (~1/3 Rich lords with 2× starting gold and 1.8× daily income vs ~2/3 Poor lords with 0.65× starting gold and 0.7× daily income).",
      "Fixed teams now fight as full alliances with shared alliance crests and banners, shared team Hill progress on the central flag, and team-grouped Leaderboards and Battle Scoreboards showing team totals and individual contributions.",
      "Improved the central Hill flag to fly the leading player's banner (or alliance banner in team modes) by default whenever unclaimed, excluded Castle Guards from Sudden Death, compacted ability scaling tooltips to slash notation (e.g. 8/12/16), fixed the War Begins roster layout, tightened the Contracts menu for mobile, and centred the camera on your base at the start of each planning day.",
    ]]] },
  { v: "v1.54 · Paladin & Necromancer Heroes", date: "2026-12-29", size: "large",
    sections: [["Paladin", [
      "Added the Paladin frontline holy champion with three skill trees: Lightbringer (Aura of Fanaticism, Consecration, Sanctuary Aura, Redemption, Eruption of Holy Fire), Hammerdin (Blessed Hammer, Hammer Toss, Vigor, Spiral Barrage, Zeal, Judgment from Above), and Aegis (Holy Shield, Blessing of Protection, Retribution Aura, Divine Intervention, Martyr's Vow, Divine Sanctuary), plus Holy Light base skill.",
    ]], ["Necromancer", [
      "Added the Necromancer ranged dark summoner with three skill trees: Deathlord (Raise Dead, Corpse Explosion, Skeletal Mastery, Grave March, Bone Armor, Army of the Damned), Soulweaver (Soul Bolt, Wailing Banshee, Decrepify, Spirit Link, Soul Siphon, Haunting Legion), and Plaguebearer (Blighted Touch, Plague Cloud, Undying Flesh, Festering Wounds, Phylactery, Abomination Form), plus Soul Harvest base skill.",
    ]], ["Art, Sprites & VFX", [
      "Added Warcraft-style portraits and all 38 painted skill icons, pixel-art hero sprites (Paladin, Necromancer, Skeleton Warrior, Vengeful Spirit, and Abomination Plague Zombie), spinning Blessed Hammers, custom ultimate VFX, and timed Abomination Form transformation in replays.",
    ]]] },
  { v: "v1.53 · Dragons, Muster Hall & Visual Upgrades", date: "2026-12-29", size: "large",
    sections: [["Units & Hero Trees", [
      "Added the Dragon as a Tier 3 flying unit (1200g, 2 unit slots, Heavy armour, splashing Magic flame breath to counter Knights; flies over walls, trees, and ground traps; cannot be Captain) with Drake Scales (T1: +20% HP, +5% armour) and Elder Dragonfire (T2: +20% ATK, 55% splash) upgrades; Bowmen, Snipers, and Archer/Sniper Towers deal +25% anti-air damage to flying units, and secondary splash hits no longer trigger lifesteal.",
      "Secondary side talents (T2b, T3b) now require at least 1 point in the adjacent main skill (T2, T3) before they can be learned.",
      "Added an interactive read-only skill tree browser directly inside the Hero Selection screen so players can inspect every class before locking in.",
      "Updated Sparkstone so every 3rd basic attack has True Strike (cannot be dodged or missed) alongside its 35 bonus magic damage zap, offering a cheap early answer to dodge.",
    ]], ["Deployment, Economy & Diplomacy", [
      "Reorganised Army → Deploy: Reserve (6 bench slots, no longer counted toward the 6-slot Field cap) at the top, Field next with Captain integrated as slot 1, followed by always-open unlocked Waves.",
      "Increased older unit resale refunds from 25% to 50% (matching older items and walls; same-day purchases still refund 100%).",
      "Removed all remaining alliance dowry remnants — alliance invitations are plain invites.",
      "Added selectable betrayal timing marks (15s, 30s, 45s, 60s) with a timing warning: if the battle ends or the target falls before the mark, the target is still notified after battle and the plotter is branded a Traitor and expelled.",
      "Fixed Orders and Alliances tab-bar alignment on mobile and desktop.",
    ]], ["Muster Hall & Cross-War Continuity", [
      "Restored the Muster Hall lobby layout showing all seats, players, open seats, and host bot controls inline alongside Host Settings and Start War buttons.",
      "Added Ready and Sit Out toggles for each war: players can drop in or sit out between wars while keeping all cross-war standings and scores, and wars cannot start until every seated human player is Ready.",
    ]], ["Banners, Hill & Combat FX", [
      "Unified alliance banners to match the pre-battle colour groupings with white animal heads from the alliance crests, flown above castles, beside roads, and across all alliance headers.",
      "Capturing or holding King of the Hill now plants the capturing/holding lord's personal crest flag in the centre, replacing the yellow flag.",
      "Fixed Trapper's Barricade & Minefield ultimate so barricades and mines reliably deploy and display detonations, and upgraded Piercing Shot, Arrow Volley, and Rain of Arrows animations.",
    ]]] },
  { v: "v1.52 · 4-Tier Item Shop, Combat & Visual Polish", date: "2026-12-27", size: "large",
    sections: [["4-Tier Item Shop", [
      "Restructured the Shop into four dedicated tabs (Tier 1 starters 120–380g, Tier 2 mid-game & orbs 500–750g, Tier 3 core & auras 850–1280g, Tier 4 apex endgame 1450–3000g), sorted cleanly by price with distinct tier borders.",
      "Added 15 new items with matching Warcraft-style icons: Quicksilver Gloves, Sparkstone, Broadsword, Chain Hauberk, Zeal Bracers, Warblade, Cloak of Warding, Maelstrom, Monkey King Bar (True Strike), Stormcaller's Edge, Skullbasher, Titan's Heart, Mirror Shield, Aegis Cuirass, and Chrono Relic.",
      "All 4 tiers remain price-gated only, flat damage, health, and attack speed item bonuses are scaled back by 30% to keep army and base investment competitive, and every item stat is editable in the Admin Balance Portal.",
    ]], ["Combat & Rules", [
      "Capped combined item + skill dodge at 40% (excluding Blade Fury) and combined damage reduction at 75% (excluding Anti-Magic Shell).",
      "Flat damage block items (Vanguard, Buckler, Ring of Protection, Mirror Shield, Shiva) now apply at 70% effectiveness for ranged heroes.",
      "Scaled back Rogue Riposte damage and cooldown, fixed Talent Tree tier 3 unlock requirements, and made Army Tempers pure strategy with no damage percentage modifiers.",
      "Balanced all 15 hero skill trees and top-tier items: fixed ranged skill cast ranges (Chain Lightning, Fireball, Arrow Volley, Headshot), protected Blade Fury's dodge from Monkey King Bar, made Frost Mage's Shatter expire with slows/roots, tuned Frost/Arcane Mage, Archer Marksman/Trapper, Shaman, and Tactician Warrior, and rebalanced Daedalus, Aegis Cuirass, Mirror Shield, and proc items.",
      "Rebalanced ultimate timings, burst, and impact across all five classes: every ultimate now starts 80% charged (20% of its cooldown remaining) across two cooldown tiers (75–100s tactical/save/buff, 115–120s heavy AoE & 28s Spirit Wolves); capped Shadow Dance repeat-hit hero burst (50% repeat damage, 65% max HP cap) while lifting Rogue base HP/armour to 620/17%; tightened Dragon-Slayer Shot (40% HP cap, 6.5-tile range, 100s CD); buffed Blade Fury strike damage (25 + 1.4× ATK, retargeting inside its 4s dodge window), Rallying Charge (+15% shield and haste/CC immunity for the Tactician and soldiers), and Avatar of War (6s, +55% AS, 45% splash, 20% active lifesteal); and stopped Empowered Synergies from shrinking Time Warp's cooldown.",
      "Army composition & aura balance pass: fixed weaker buffs overwriting stronger active buffs and separated item auras from skill buffs so Banner, Iron Standard, and Aegis Cuirass stack cleanly; excluded siege engines from Armoury upgrades, aura items, hero army buffs, and Cleric heals; tuned Cleric Twin Prayer and Sanctuary Chorus to 40% healing on secondary targets (50% on other Clerics), allowed all non-Rapier shop items (including auras and Rune of Homecoming) on Captains with all item stats, procs, actives, regen, buffs, and auras scaled to 50%, trimmed Totemic Shaman and Vanguard Fortress Wall, and buffed Raiders, Bowmen (Double Shot every 2nd attack), Battle Mages, and Tactician Inspiring Presence.",
      "Systemic balance safeguards: capped total hero cooldown reduction at 45% (across Charm, Chrono Relic, and Arcane Surge) and capped Lone Wolf at +30% max health and damage.",
      "Endgame max-army balance & stability pass: scaled Grounding Totem HP with Shaman max HP and Spirit Wolves with Shaman level, lifted Shaman base HP/range (600 / 1.9) and Rogue Shadow Dance / Deadly Cloud ultimates, trimmed Pyromancy Combustion / Meteor burn DPS, Arcane Empowered Synergies CDR, and Chrono Relic CDR (18%), and fixed a rare crash when a melee hero died to reflected damage mid-cast.",
    ]], ["Economy, Waves & Traps", [
      "Rebalanced daily gold flow and snowball variance: Day 1 starts at 450g, base pay is 380g (+100g/day), Fortress (320g, +80g/day) and Citadel (520g, +160g/day) offer sharper eco-vs-tempo trade-offs, unit kill spoils are 5% of cost, Tavern bets cap at 200g per market (Day Winner pays 1st place only up to 4.0×, First Knocked Out caps at 2.5×, betting closes on Day 7), tied mercenary bids now side with the lowest-ranked underdog, alliance dowries have been removed, and full-slot gift fallback pays 200g.",
      "Tuned unit, tower, trap, and item outliers: buffed Catapults, Battle Mages, Dwarven Snipers, Bomb/Magic/Sniper Lv3 towers, and underperforming items (Ring of Health, Quicksilver Gloves, Zeal Bracers, Talisman of Will, Warblade, Snare Net, Aegis Cuirass) while trimming Battering Ram, Raider, permanent traps, Maelstrom, Orb of Corruption, Banner of Might, and Mender's Charm; fixed tower sell refund calculation.",
      "Reinforcement waves now unlock free with Castle Tier (T1 = Wave 1, T2 = Wave 2, T3 = Wave 3).",
      "Leaderboard rank bounties now scale up across the 7-day war, and castle kill gold scales with the defeated lord's hero level.",
      "Snare traps now trigger only on enemy heroes within 1.5 tiles, rooting heroes in the area for 3 seconds.",
      "Battles now auto-tiebreak immediately when no mobile units, hero respawns, or reinforcement waves remain.",
      "Upgraded unit movement with full-map smart pathing around trees, castles, towers, and wall blockades: soldiers and Powder Carts route around open wall gaps, smash through sealed castles, and siege breakers push straight through enemy walls; bots now purchase across the full item shop.",
    ]], ["Visuals & UX", [
      "Returned to the regular map by default and cached live event settings to eliminate the winter map flash on open.",
      "Added procedural non-sprite shots for Lv1 and Lv2 towers, a dedicated compact Fire Orb splash animation, and distinct target-hit effects for Frost, Poison, Corruption, and Fire orbs.",
      "Reinstated Traitor Cam with a slow pan to the traitor on betrayal and a smooth return 2 seconds later.",
      "Placing a trap, tower, or wall now returns you directly to the Base Defences tab.",
    ]]] },
  { v: "v1.51 · Live battles", date: "2026-12-23", size: "large",
    sections: [["Watch together", [
      "At battle time the fight fills the screen. Join during a battle to choose Watch live, Watch replay, or Skip to scoreboard, and see how many lords are viewing.",
      "Tap any hero, soldier, wall or castle during the live battle to inspect its stats, skills, cooldowns and items in the unit details panel underneath.",
      "Pause, rewind or speed up to 4×, tap Go live to catch up to the shared clock, or tap Leave at any point to return to the game.",
      "Drag and zoom around the battlefield, see the whole map or switch between your hero and keep, even while paused.",
    ]], ["Hero ultimates", [
      "Check any hero in a replay to see if their ultimate is unarmed, charging, waiting for combat or used.",
      "Your daily highlights always include your cast. Tap its time in the report to watch it or open another lord’s build to see theirs.",
    ]], ["Betrayals", [
      "A banner names the traitor. A dagger and a red and gold ring mark each victim as the action slows, leaving your camera on your chosen view.",
    ]]] },
  { v: "v1.50.7 · Defensive fire", date: "2026-12-23", size: "small",
    small: [
      "Your castle and towers only fire at enemies marching against you or targeting your hero, troops or defences. Passing armies are safe from shots and Bomb Tower splash.",
    ] },
  { v: "v1.50.6 · Proxy mercenary auctions", date: "2026-12-22", size: "small",
    small: [
      "Mercenary bidding is now an ascending proxy auction in 25g steps: set your max bid upfront, pay only 25g above the next highest bidder (or the minimum if uncontested), and get the rest back.",
      "Minimum mercenary bids are cut to 25%, multi-unit and single-unit mercenary HP is rebalanced (with +0.5 range on ranged mercs), and equal max bids go to the highest-ranked lord.",
    ] },
  { v: "v1.50.5 · Rapier backpack and base defences", date: "2026-12-22", size: "small",
    sections: [
      ["Divine Rapier", ["Picking up a Divine Rapier with six items moves your cheapest item into the backpack. It stays yours and equips again when a slot opens."]],
      ["Base defences", ["Castles and towers can still defend your base and fire onto open ground. Their shots and Bomb Tower splash can no longer hit targets inside another base."]],
    ] },
  { v: "v1.50.4 · Passing armies", date: "2026-12-22", size: "small",
    small: [
      "Armies passing on the road steer around each other within 2.6 tiles. Later targets still wait their turn.",
      "When one fighter hits another, both armies can fight each other at normal reach for 8 seconds after the last hit.",
    ] },
  { v: "v1.50.3 · Tower buffs, delayed betrayal & Santa Rapier", date: "2026-12-22", size: "small",
    small: [
      "All placeable towers now have 2x damage, +100% HP, +1.5 tile range (Sniper Tower 4.5 range), and counter-priority targeting; castle towers deal 2x damage with +1.5 tile range.",
      "Betrayal heroes now initiate their betrayal approach 10–15 seconds into the battle.",
      "Heroes without a Divine Rapier now go for the nearest one on the ground within 3 tiles.",
      "Santa can carry one unclaimed Rapier into the next battle (+100 attack) and drops it on death. Any extras start at the centre of the map.",
      "Fixed Divine Rapier bugs where Santa could drop a Rapier as a gift item or a hero who died holding a dropped Rapier could still keep it.",
    ] },
  { v: "v1.50.2 · End-of-day builds", date: "2026-12-21", size: "small",
    small: [
      "Scouting and reports show each hero’s final level and items. Rehearsals and missed turns include Santa gifts.",
      "Rapier icons follow pickups and drops, even when you rewind.",
      "Sell a wall from Defences or the map for 17 gold, or refund it for 35 gold on the day you build it.",
    ] },
  { v: "v1.50.1 · Reckless heroes", date: "2026-12-21", size: "small",
    small: [
      "Reckless heroes now stay in the fight even below 12% health.",
      "Shortened alliance notices, betrayal invites and shared plan instructions.",
    ] },
  { v: "v1.50 · Alliance flags", date: "2026-12-21", size: "large",
    large: [
      "Castles in a known alliance fly matching flags and mark each road with one banner. Personal shields and army colours stay yours.",
      "Five trees curve back between neighbouring castles, one tile closer to the bases. Troops move around the new cover.",
      "Stone paths match the centre circle on grass and snow.",
    ],
    small: [
      "Clerics stay with their own Front or Guard and still heal nearby allies in rehearsals and battles.",
      "Posting a battle plan now removes allied targets from the rehearsal copy, keeping betrayals private.",
      "Trees, walls, banners and troops overlap according to where they stand, both in planning and during battle.",
    ] },
  { v: "v1.49 · Change sides before battle", date: "2026-12-21", size: "large",
    large: [
      "Leave an alliance and join another during the same planning phase, even with sealed orders.",
      "Former allies get a departure alert and lose access to each other’s shared plans. The other two members of a trio stay together.",
      "In a trio you can privately ask one ally to stay with you when you betray the other. Accepting keeps your alliance without ordering an attack. Ignoring leaves the invitation pending for the sender.",
      "The pre-battle screen shows which lords switched sides or chose to fight alone.",
      "Passing armies only start fights if one currently targets the other. They still fight back, defend nearby allies and contest the hill. Once your picks run out, anyone is fair game.",
      "Assault marches to your current target’s closest unit, hero or castle. Hero Hunt moves on when each hero falls, even if their castle stands.",
    ],
    small: [
      "Whetstone now adds 7 attack in battle. Gauntlets of Power and Daedalus each add 14, matching the shop.",
      "The Captain’s planning panel now counts bonus attack from items once.",
    ] },
  { v: "v1.48.1 · Battle replays", date: "2026-12-21", size: "small",
    small: [
      "New battles with friends keep their original rules for Watch and Highlights, even after a balance update.",
      "Restored the first four replays of the war that began on 17 December, including the corrected sudden-death places on Day 1.",
      "If a replay doesn’t match the official result, the game shows a message and skips playback. Scores stay the same.",
    ] },
  { v: "v1.48 · Captain Slot & Spirit Wolves", date: "2026-12-21", size: "large",
    sections: [
      ["Deploy & Captain", [
        "Replaced the guard assignment slot on the Deploy screen with a Captain slot: promote one non-engine field soldier for +30% max health, +30% attack damage, and one item slot (any shop item except Divine Rapier).",
        "Captains wear a gold star in replays and show their equipped item and cooldowns in the unit inspector.",
      ]],
      ["Visuals & notifications", [
        "Redesigned Shaman Spirit Wolves with shaded pixel-art idle, run, leap, and summon-howl animations tinted in the owner's colour.",
        "Added a monochrome crossed-swords status bar badge icon for mobile push notifications.",
      ]],
    ] },
  { v: "v1.47 · Betrayal Overhaul & Powder Cart", date: "2026-12-21", size: "large",
    sections: [
      ["Betrayal", [
        "Betrayal now starts immediately at battle start (no trigger conditions), locks your first target slot (or first two when betraying both allies) until betrayed allies fall, and sends your Front army alongside your hero with peel-off decoys.",
        "Streamlined Alliances into Leave alliance vs Betray alliance: choose Betray Base (1 or both allies, exact 50% castle max HP pure damage) or Betray Hero (1 ally only, exact 50% hero max HP pure damage, then hunts their hero and castle).",
        "Once revealed, only the traitor is cast out of the alliance while the remaining two stay allied, and betrayers wear a crimson TRAITOR badge for the rest of the war.",
      ]],
      ["Powder Cart", [
        "Powder Cart blast radius is now 1.5 tiles with a pulsing detonation warning ring, so carts destroyed outside a wall can no longer blast a castle behind it.",
      ]],
    ] },
  { v: "v1.46 · War profile, defences & totems", date: "2026-12-20", size: "large",
    sections: [
      ["War profile & patch notes", [
        "Open War profile in the Muster Hall (or Menu → Current war) to edit your banner and preview or save victory, elimination, and per-target taunts even after sealing orders.",
        "Patch notes now list releases and announcements together by date, newest first, with highlighted announcements keeping their pin beside the title.",
      ]],
      ["Defences & totems", [
        "Towers and walls stay fixed once placed; ground traps can still be moved without disturbing a unit standing on them, and timber/stone walls connect cleanly on diagonals.",
        "Grounding Totem and Totem of the Titan have updated carved sprites, healing pulses, shatter/fade animations, tap-to-inspect details, and battle-stat credit.",
      ]],
    ] },
  { v: "v1.45 · Alliance Notice Board, Siege Buffs & Defences", date: "2026-12-20", size: "large",
    sections: [
      ["Alliances", [
        "Alliance Notice Board: allied lords get a private Board tab inside Alliances to post coordination notices and share battle plans for Rehearse without leaking betrayals, bids, or bets.",
        "Alliance victory podium places the winning lord in the centre with allies flanking on the left and right.",
      ]],
      ["Siege, Clerics & defences", [
        "Siege engine health increased: Battering Ram 750 → 1500 HP, Powder Cart 240 → 1500 HP, and Catapult 450 → 900 HP.",
        "Clerics now strictly heal injured allies without attacking enemies.",
        "Units and heroes can stand on traps (tap the unit, then Trap to move or sell the trap underneath), and stone wall end towers update cleanly as you extend or breach a line.",
      ]],
    ] },
  { v: "v1.44 · War menus & deployment", date: "2026-12-19", size: "large",
    sections: [
      ["Menus & registration", [
        "Unified the title and map menu: Your wars handles switching and joining, Settings covers account, sound and alerts, Patch notes opens directly from the menu, and Practice against bots sits under Help & feedback.",
        "Registration now lets you pick an army colour, banner, and taunts upfront; Reset plan safely preserves earlier skills, items, and fought armies.",
      ]],
      ["Deployment & replays", [
        "Army → Deploy brings placement, reserve, wave purchases, and timing together (swapping from reserve keeps both soldiers), and Seal opens the relevant editor and returns you to review.",
        "Rehearsals and replays now show accurate health bars as Lone Wolf starts or ends, even when rewinding.",
      ]],
    ] },
  { v: "v1.43 · Orders, combat & battle reports", date: "2026-12-19", size: "large",
    sections: [
      ["Orders & economy", [
        "Seals wait for server confirmation, missed days keep army orders without repeating wagers, rituals, or ultimates, and gifts, dowries, odds, and Rapier transfers settle once.",
      ]],
      ["Combat & reports", [
        "Fire Towers deal 4× damage to siege engines; Warrior taunts, shields, independent Rapier drops, and leaving an alliance (keeping the others allied) resolve consistently.",
        "Reports show settled gold and combat stats, war highlights use saved clips, and Practice tracks real standings and replays from original orders.",
      ]],
    ] },
  { v: "v1.42 · Combat, alliances, map & mobile overhaul", date: "2026-12-18", size: "large",
    sections: [
      ["Alliances & combat AI", [
        "Fallen castles' armies stay allied, heroes defend nearby allies and stay in base-defence fights, and armies route directly through allied flanks when shorter.",
        "Guard heroes use a tighter 4.5-tile leash, Hold the Hill lasts 3 minutes, surround-slow shows a dashed ring, and lifesteal counts only real HP lost.",
      ]],
      ["Map, walls & Divine Rapier", [
        "Mirror-symmetric castle seats and trees, auto-connecting diagonal walls with 100% same-day refunds and replay inspection, and clock-aligned hourly battles.",
        "Added a dedicated Rehearse button and opened Divine Rapier to any buyer with a golden beam and pre-battle spotlight.",
      ]],
      ["Mobile & host controls", [
        "Smoother 60fps planning and replays (eliminating green flashes and frame-skip stutter), reliable planning auto-saves, auto-advance once everyone seals, and an Admin Notification Manager.",
      ]],
    ] },
  { v: "v1.41 · Santa Has Come to Town", date: "2026-12-18", size: "large", img: "icons/ui/santa_event.jpg",
    sections: [
      ["Santa on the Hill & winter map", [
        "Armoured Santa guards the central hill every battle, awarding 60 + 30 × day gold plus a free tiered hero item to whoever lands the killing blow.",
        "Seasonal snowy battlefield with decorated Christmas trees, gentle snowfall, and Christmas hats on every hero.",
      ]],
      ["Shop refunds", [
        "Items bought during the current planning phase now refund for the full price paid (older items and free gifts still sell for half price).",
      ]],
    ] },
  { v: "v1.40 · Mid-war seat expansion & bot takeover", date: "2026-12-18", size: "large",
    large: [
      "Hosts can expand an active war up to 12 lords mid-war; the map resizes cleanly and automatically remaps every lord's and rival's units, heroes, and walls to their new castles.",
      "Invited friends can claim any open bot seat mid-war from the Friends Game screen, starting in last place with the war's average hero level and cumulative gold for that day.",
    ] },
  { v: "v1.39 · Betrayal overhaul", date: "2026-12-18", size: "large",
    large: [
      "Betrayal ambush & army escort: your hero and Front army march together to plant bombs on allied keeps, detonate them together, and immediately finish the castles.",
      "Duration-scaled betrayal points (+2 base plus +1 per consecutive prior day allied, computed server-side from battle history), and removed the old +20% war-long feud damage bonus.",
    ] },
  { v: "v1.38 · Real-time alliances & Tavern odds", date: "2026-12-18", size: "large",
    sections: [
      ["Real-time alliances", [
        "Invites, declines, and 3rd-member approvals resolve live during planning (including Day 1), with Public/Private visibility controls and private same-day anonymity.",
      ]],
      ["Targeting & Tavern", [
        "Scouting hints on target lists (yesterday's build tags, Neighbours, and who hit you), tighter Front orders, and Enemy castle target priority for Hero, Melee, and Ranged.",
        "Tuned Tavern betting odds (top 3 favourites pay 1.4×, 1.5×, and 1.6×; 4th pays 2.0× scaling up to 6.0×) and updated the guide and tutorial wizard.",
      ]],
    ] },
  { v: "v1.37 · Tavern, spoiler-free results & Sudden Death", date: "2026-12-18", size: "large",
    sections: [
      ["Tavern & betting", [
        "New Tavern under Shop with Betting and Mercenaries tabs: place 25g-step wagers on Day Winner or First Knocked Out with rank-based odds, revealed publicly before battle and paid out at the end.",
        "Mercenaries move into the Tavern from Day 4 onward.",
      ]],
      ["Sudden Death & combat", [
        "Sudden Death moved to 5:00 with a 2-minute cap and fairer revive-based hero entry health (100% / 80%+ / 60%+); reinforcement wave deadlines aligned to 1:30, 3:00, and 4:30.",
        "Heroes must stand still out of combat for 2 seconds before regenerating at base; unit kill gold set to 5% of cost, hero kill scaling to 5g/level, and top-3 keep bounties doubled.",
      ]],
      ["Results & hosting", [
        "Spoiler-free battle notifications and results screen so you can watch the replay first, redesigned share scorecards, and open hosting so any signed-in player can create a war.",
      ]],
    ] },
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
    if (p) {
      const customSecs = p.sections && p.sections.length ? p.sections.map(([t, a]) => sec(esc(t), a)).join("") : "";
      return `<h3>${esc(p.v)} ${badge(p.size)}${date}</h3>${p.img ? `<div class="santa-ev-banner" style="margin:6px 0 8px"><img alt="" src="${p.img}"></div>` : ""}${customSecs}${sec("Large changes", p.large)}${sec("Small changes & fixes", p.small)}${sec("Bug fixes", p.fixes)}${sec("Balance", p.balance)}${sec("Game changes", p.changes)}`;
    }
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

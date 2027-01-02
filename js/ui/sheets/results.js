// Battle results and deployment sheets

function recapStats(R) {
  const per = {}; R.order.forEach(pid => per[pid] = { dealt: 0, kills: 0, healed: 0, toCastle: 0 });
  R.tel.ents.forEach(e => { const p = per[e.pid]; if (!p) return; p.dealt += e.dealt; p.kills += e.kills; p.healed += e.healed; p.toCastle += e.toCastle; });
  const score = p => p.dealt + p.healed * .6 + p.kills * 120;
  const mvp = R.order.slice().sort((a, b) => score(per[b]) - score(per[a]))[0];
  return { per, mvp };
}
// The end of the war: the podium and the war-long prizes, worked out from the frozen war summary when available,
// or from the week's saved battles plus the one just fought.
function warFinale(R, N) {
  const warNo = LIVE.config?.war || 1;
  const frozen = (LIVE.prevWar && LIVE.prevWar.war === warNo && LIVE.prevWar.summary)
    || LIVE.config?.hall?.find(h => h.war === warNo)?.summary || null;
  if (frozen && Array.isArray(frozen.rank) && frozen.rank.length) {
    const byPid = Object.fromEntries(frozen.rank.map(r => [r.pid, r]));
    const ord3 = ["1st", "2nd", "3rd"];
    const nameOfLord = p => (p.pid === R.me ? "You" : (p.name || N(p.pid)));
    const prizes = Array.isArray(frozen.prizes) && frozen.prizes.length
      ? frozen.prizes.map(pr => [pr.title, pr.pid, pr.text])
      : (typeof buildWarPrizes === "function" ? buildWarPrizes(frozen.rank).map(pr => [pr.title, pr.pid, pr.text]) : []);
    return `<div class="sec finale"><h3>⚔ The war is won</h3>
      ${frozen.rank.slice(0, 3).map((p, i) => `<div class="place${p.pid === R.me ? " me" : ""}"><span class="ord"><span class="rk-c r${i + 1}">${ord3[i]}${rankCrownSVG(i + 1)}</span></span>${crestMark(p.pid, p.color || "#888", "bcrest", p.banner || (typeof defaultBanner === "function" ? defaultBanner() : null))}<span><b>${esc(nameOfLord(p))}</b>${i === 0 ? `<br><span class="muted">Winner of the war</span>` : ""}</span><span class="pts">${p.pts || 0}<small>points</small></span></div>`).join("")}
      ${prizes.length ? `<h3 style="margin-top:10px">War prizes</h3><ul class="pacts">${prizes.map(([t, pid, txt]) => `<li><b>${t}</b> · ${esc(nameOfLord(byPid[pid] || { pid }))}${pid === R.me ? " (you)" : ""} <span class="muted">· ${esc(txt)}</span></li>`).join("")}</ul>` : ""}</div>`;
  }
  const days = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === R.week && k !== replay.day).sort().map(k => LIVE.battles[k].results || []).concat([R.results]);
  const tot = {}, best = {}, stats = {}, sum = (f) => { const o = {}; days.forEach(d => d.forEach(r => { o[r.pid] = (o[r.pid] || 0) + (f(r) || 0); })); return o; };
  days.forEach(d => d.forEach(r => {
    tot[r.pid] = (tot[r.pid] || 0) + r.points;
    if (r.points > (best[r.pid] || 0)) best[r.pid] = r.points;
    const s = stats[r.pid] || (stats[r.pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 });
    s.pts += r.points || 0; if (r.place === 1) s.wins += 1; s.castles += r.castles || 0; s.kills += r.kills || 0; s.dmg += r.dmg || 0;
  }));
  const rank = R.order.slice().sort((a, b) => typeof compareStandings === "function" ? compareStandings(a, b, stats, "war" + (LIVE.config?.war || 1)) : ((tot[b] || 0) - (tot[a] || 0)));
  const through3 = rankMap((() => { const o = {}; days.slice(0, 3).forEach(d => d.forEach(r => { o[r.pid] = (o[r.pid] || 0) + r.points; })); return o; })(), R.order), wins = sum(r => r.place === 1 ? 1 : 0);
  const top = (o, min = 1) => { const k = Object.keys(o).sort((a, b) => (o[b] - o[a]) || (rank.indexOf(a) - rank.indexOf(b)))[0]; return k && o[k] >= min ? [k, o[k]] : null; };
  const moved = {}; rank.forEach((pid, i) => { if (through3[pid]) moved[pid] = through3[pid] - (i + 1); });
  const prizes = [["Kingslayer", top(sum(r => r.castles)), n => `${n} castle${n === 1 ? "" : "s"} taken`], ["Oathbreaker", top(sum(r => r.treachery)), n => `${n} betrayal${n === 1 ? "" : "s"}`], ["Hero hunter", top(sum(r => r.kills)), n => `${n} hero kill${n === 1 ? "" : "s"}`], ["Butcher", top(sum(r => r.ukills)), n => `${n} unit kill${n === 1 ? "" : "s"}`],
    ["Best day", top(best), n => `${n} points in one battle`], ["Day winner", top(wins), n => `${n} day${n === 1 ? "" : "s"} won`], ["Most improved", top(moved), n => `up ${n} place${n === 1 ? "" : "s"} since day 3`]].filter(x => x[1]);
  const ord3 = ["1st", "2nd", "3rd"], col = pid => (R.results.find(r => r.pid === pid) || {}).color || "#888", ban = pid => ((R.meta || []).find(m => m.kind === "castle" && m.pid === pid) || {}).banner || null;
  return `<div class="sec finale"><h3>⚔ The war is won</h3>
    ${rank.slice(0, 3).map((pid, i) => `<div class="place${pid === R.me ? " me" : ""}"><span class="ord"><span class="rk-c r${i + 1}">${ord3[i]}${rankCrownSVG(i + 1)}</span></span>${crestMark(pid, col(pid), "bcrest", ban(pid))}<span><b>${esc(N(pid))}</b>${i === 0 ? `<br><span class="muted">Winner of the war</span>` : ""}</span><span class="pts">${tot[pid] || 0}<small>points</small></span></div>`).join("")}
    ${prizes.length ? `<h3 style="margin-top:10px">War prizes</h3><ul class="pacts">${prizes.map(([t, [pid, n], f]) => `<li><b>${t}</b> · ${esc(N(pid))}${pid === R.me ? " (you)" : ""} <span class="muted">· ${f(n)}</span></li>`).join("")}</ul>` : ""}</div>`;
}
function resultsSheet() {
  const R = replay.res, me = R.results.find(r => r.pid === R.me), ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  const N = p => (R.names && R.names[p]) || (R.results.find(r => r.pid === p) || {}).name || "Someone";
  const { per, mvp } = recapStats(R), mv = per[mvp], mine = per[R.me];
  const moments = buildReel(R), dayNo = replay.day ? weekdayOf(replay.day) : DAY;
  // pacts: who was allied at the start, and who broke faith
  const bet = (R.hl || []).filter(h => h.kind === "betray" || h.kind === "bomb");
  const pactLines = (R.transfers || []).filter(t => t.from === R.me || t.to === R.me).map(t => {
    const other = t.from === R.me ? t.to : t.from, broke = bet.find(h => (h.pid === other && h.other === R.me) || (h.pid === R.me && h.other === other));
    const gold = t.gold ? ` · ${t.gold} gold ${t.from === R.me ? "paid" : "received"}` : "";
    return `<li><b>${esc(N(other))}</b>${gold} · ${broke ? (broke.pid === R.me ? `you broke it at ${fmt(broke.t)}` : `<span class="bad">betrayed you at ${fmt(broke.t)}</span>`) : "kept"}</li>`; });
  bet.filter(h => !(R.transfers || []).some(t => (t.from === R.me || t.to === R.me) && [t.from, t.to].includes(h.pid) && [t.from, t.to].includes(h.other))).forEach(h =>
    pactLines.push(h.failed
      ? `<li class="bad">🗡 ${esc(N(h.pid))} plotted to betray ${esc(h.other === R.me ? "you" : N(h.other))} at ${h.at || Math.round(h.t)}s (foiled — branded Traitor and cast out)</li>`
      : `<li class="muted">${esc(N(h.pid))} ${h.pid === R.me ? "betray" : "betrayed"} ${esc(h.other === R.me ? "you" : N(h.other))} at ${fmt(h.t)}</li>`));
  bet.filter(h => h.backedBy).forEach(h =>
    pactLines.push(`<li>${esc(N(h.backedBy))} sided with ${esc(N(h.pid))} against ${esc(N(h.other))}.</li>`));
  // gold: tomorrow's income for live games
  const myGb = R.goldBreak && R.goldBreak[R.me], myGParts = typeof goldParts === "function" ? goldParts(myGb) : [];
  let goldLine = `<div class="stat"><b>${signedGold(me.gold || 0)}</b><span>battle gold${myGParts.length ? ` (${myGParts.join(", ")})` : " including bounties, contracts and bets"}</span></div>`;
  { const lv = R.lvl && R.lvl[R.me]; if (lv) goldLine += `<div class="stat"><b>${lv.gain ? "+" + lv.gain : "0"}</b><span>hero level${lv.gain === 1 ? "" : "s"} gained${lv.gain ? ` (now ${lv.from + lv.gain})` : ""}</span></div>`; }
  if (isLive() && replay.day && R.board && dayNo < 7) {
    const { base, castle, catchUp, hires, total } = incomeFor(R.me, R.week, replay.day);
    const parts = [base + " base", castle && castle + " from your castle", catchUp && catchUp + " catch-up",
      hires && "−" + hires + " hires", signedGold(me.gold || 0) + " battle gold"];
    goldLine += `<div class="stat"><b>${signedGold(total)}</b><span>gold tomorrow (${parts.filter(Boolean).join(", ")})</span></div>`;
  }
  const finale = isLive() && replay.day && dayNo === 7 && R.week ? warFinale(R, N) : "";
  const banOf = pid => ((R.meta || []).find(m => m.kind === "castle" && m.pid === pid) || {}).banner || null;
  const tGroups = typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(R.order, R.modeId, N) : null;
  const board = R.board ? (() => { const after = { ...R.board }; R.results.forEach(r => after[r.pid] = (after[r.pid] || 0) + r.points);
    if (tGroups) {
      const teams = tGroups.map(g => {
        const mems = g.pids.map(pid => ({ pid, r: R.results.find(x => x.pid === pid), tot: after[pid] || 0 })).filter(x => x.r).sort((a, b) => b.tot - a.tot);
        const tot = mems.reduce((s, x) => s + x.tot, 0), today = mems.reduce((s, x) => s + (x.r.points || 0), 0);
        return { ...g, mems, tot, today, mine: g.pids.includes(R.me) };
      }).sort((a, b) => b.tot - a.tot);
      return teams.map((t, ti) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
        <div class="tgrp-hd"><span class="ord">${ord(ti + 1)}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}</b><small>+${t.today} today</small></div><span class="pts">${t.tot}<small>pts</small></span></div>
        <div class="tgrp-mems">${t.mems.map(({ pid, r, tot }) => `<div class="place compact${pid === R.me ? " me" : ""}"><span class="ord">·</span>${crestMark(pid, r.color, "bcrest", banOf(pid))}<span><b>${esc(N(pid))}</b> <span class="muted">+${r.points}</span></span><span class="pts">${tot}<small>pts</small></span></div>`).join("")}</div>
      </div>`).join("");
    }
    const ordIds = R.order.slice().sort((a, b) => after[b] - after[a]), bron = ordIds.length >= 2 && ordIds.some(id => (after[id] || 0) > 0) ? ordIds[ordIds.length - 1] : null;
    return ordIds.map((pid, i) => { const r = R.results.find(x => x.pid === pid), was = rankMap(R.board, R.order)[pid], move = was ? was - (i + 1) : 0;
      return `<div class="place${pid === R.me ? " me" : ""}"><span class="ord">${i + 1}</span>${crestMark(pid, r.color, "bcrest", banOf(pid))}<span><b>${esc(N(pid))}${lordTagsHTML(pid, { bronson: bron })}</b>${move ? ` <span class="${move > 0 ? "up" : "down"}">${move > 0 ? "▲" : "▼"}${Math.abs(move)}</span>` : ""}<br><span class="muted">+${r.points} today</span></span><span class="pts">${after[pid]}<small>points</small></span></div>`; }).join(""); })() : "";
  const dayTeams = tGroups ? (() => {
    const byPid = Object.fromEntries(R.results.map(r => [r.pid, r]));
    return tGroups.map(g => {
      const mems = g.pids.map(id => byPid[id]).filter(Boolean).sort((a, b) => (b.points || 0) - (a.points || 0) || a.place - b.place);
      const totPts = mems.reduce((s, r) => s + (r.points || 0), 0);
      const totKills = mems.reduce((s, r) => s + (r.kills || 0), 0);
      const totUkills = mems.reduce((s, r) => s + (r.ukills || 0), 0);
      const totCastles = mems.reduce((s, r) => s + (r.castles || 0), 0);
      const totCx = mems.reduce((s, r) => s + ((r.contract || (r.pts && r.pts.contract)) ? 1 : 0), 0);
      const totHill = mems.reduce((s, r) => s + (r.hill || 0), 0);
      return { ...g, mems, totPts, totKills, totUkills, totCastles, totCx, totHill, mine: g.pids.includes(R.me) };
    }).filter(t => t.mems.length).sort((a, b) => b.totPts - a.totPts || b.totCastles - a.totCastles);
  })() : null;
  const byPts = R.results.slice().sort((a, b) => (b.points || 0) - (a.points || 0) || a.place - b.place);
  const placingsHTML = dayTeams ? dayTeams.map((t, ti) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
      <div class="tgrp-hd"><span class="ord">${ord(ti + 1)}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}${ti === 0 ? ` <span class="tgrp-win">Victory</span>` : ""}</b><div class="tgrp-stats"><span>⚔ ${t.totKills}</span><span>☠ ${t.totUkills}</span><span>♜ ${t.totCastles}</span>${t.totCx ? `<span>📜 ${t.totCx}</span>` : ""}${t.totHill ? `<span>⛰ Hill</span>` : ""}</div></div><span class="pts">${t.totPts}<small>pts</small></span></div>
      <div class="tgrp-mems">${t.mems.map(r => `<div class="place compact${r.pid === R.me ? " me" : ""}"><span class="ord">·</span>${crestMark(r.pid, r.color, "bcrest", banOf(r.pid))}<span><b>${esc(N(r.pid))}</b> · ${CLASSES[r.cls].name} <span class="muted">${r.fellAt != null ? `fell ${fmt(r.fellAt)}` : "standing"}</span></span><span class="pts">${r.points}<small>${r.kills || 0}K · ${r.castles || 0}C</small></span></div>`).join("")}</div>
    </div>`).join("") : byPts.map((r, i) => `<div class="place${r.pid === R.me ? " me" : ""}"><span class="ord">${ord(i + 1)}</span>${crestMark(r.pid, r.color, "bcrest", banOf(r.pid))}<span><b>${esc(N(r.pid))}</b> · ${CLASSES[r.cls].name}<br><span class="muted">${r.fellAt != null ? `Castle fell at ${fmt(r.fellAt)}` : "Still standing"}</span>${ptsBreakHTML(r)}${typeof goldBreakHTML === "function" ? goldBreakHTML(R.goldBreak && R.goldBreak[r.pid], r.gold) : ""}</span><span class="pts">${r.points}<small>${r.kills || 0} hero · ${r.ukills || 0} unit · ${r.castles || 0} castle${r.castles === 1 ? "" : "s"}</small></span></div>`).join("");
  const myTeamIdx = dayTeams ? dayTeams.findIndex(t => t.mine) : -1;
  const myTeam = myTeamIdx >= 0 ? dayTeams[myTeamIdx] : null;
  const winTeam = dayTeams && dayTeams[0] ? dayTeams[0] : null;
  const verdictTitle = dayTeams
    ? (myTeamIdx === 0 ? `Team Victory · ${esc(myTeam.name)}` : `${esc(winTeam.name)} Victory`)
    : (me.place === 1 ? (R.team ? "Victory, together" : "Victory") : ord(me.place) + " of " + R.results.length);
  const verdictSub = dayTeams
    ? (myTeam ? `Your team finished ${ord(myTeamIdx + 1)} with ${myTeam.totPts} pts · ` : "") + (R.rehearsal ? `You would score ${me.points} pt${me.points === 1 ? "" : "s"}` : `You contributed ${me.points} pt${me.points === 1 ? "" : "s"}`)
    : `${R.team ? "Allies won the Daily Siege together. " : ""}${R.rehearsal ? `Would score ${me.points} point${me.points === 1 ? "" : "s"}` : `${me.points} point${me.points === 1 ? "" : "s"} toward this week's leaderboard`}`;
  return head(null, R.rehearsal ? `Day ${dayNo} Rehearsal` : `Day ${dayNo} Recap`, `The fighting lasted ${fmt(R.duration)}`) + `<div class="body">
    ${R.rehearsal ? `<p class="twistnote">A rehearsal: your current orders against what you know of your rivals. Nothing here counts toward the war.</p>` : ""}
    <div class="verdict"${dayTeams && winTeam ? ` style="border-color:${winTeam.col}"` : ""}><b>${verdictTitle}</b><span class="muted">${verdictSub}</span>${ptsBreakHTML(me, "pbreak vbreak")}</div>
    <div class="row"><button class="btn wax" data-act="reel">Play highlights</button>${canRecord() && window.claude ? `<button class="btn wood" data-act="reelrec">Save highlights video</button>` : ""}</div>
    ${ultimateReplayButton("", R.me, R.ultTimes?.[R.me], R.hl.find(h => h.kind === "ult" && h.pid === R.me)?.ab)}
    <div class="stats">
      <div class="stat"><b>${Math.round(mine.dealt).toLocaleString()}</b><span>damage by your army</span></div>
      <div class="stat"><b>${me.kills || 0}</b><span>hero kills</span></div>
      <div class="stat"><b>${me.ukills || 0}</b><span>unit kills</span></div>
      ${goldLine}
    </div>
    ${personalReport(R)}
    ${typeof bountiesClaimedHTML === "function" ? bountiesClaimedHTML(R.bountiesClaimed, N) : ""}
    ${typeof wagersHTML === "function" ? wagersHTML(R.wagers, N) : ""}
    ${(() => { const mvr = R.results.find(r => r.pid === mvp) || {}; return `<div class="sec mvp"><h3>Hero of the day</h3><div class="spread"><span>${crestMark(mvp, R.colors[mvp], "bcrest", banOf(mvp))}<b>${esc(N(mvp))}</b> · ${CLASSES[mvr.cls].name}</span>
      <span class="muted">${Math.round(mv.dealt).toLocaleString()} damage · ${mvr.kills || 0} hero kill${mvr.kills === 1 ? "" : "s"} · ${mvr.ukills || 0} unit kill${mvr.ukills === 1 ? "" : "s"}${mv.healed > 200 ? ` · ${Math.round(mv.healed)} healed` : ""}</span></div></div>`; })()}
    ${moments.length ? `<div class="sec"><h3>Key moments</h3><ol class="moments">${moments.map(m => `<li><button data-act="rjump" data-v="${m.a.toFixed(1)}"><span class="mt">${fmt(m.h.t)}</span><span><b>${esc(m.title)}</b><br><span class="muted">${esc(m.sub)}</span></span></button></li>`).join("")}</ol></div>` : ""}
    ${finale}
    ${diplomacySection(R)}
    ${pactLines.length ? `<div class="sec"><h3>Pacts</h3><ul class="pacts">${pactLines.join("")}</ul></div>` : ""}
    ${board ? `<div class="sec"><h3>${isLive() ? "This week's leaderboard" : "Practice standings"}</h3>${board}</div>` : ""}
    <div class="sec"><h3>${tGroups ? "Team placings" : "Final placings"}</h3>${placingsHTML}
    ${dayNo === 7 ? `<p class="muted"><b>Day 7 Finale:</b> Top 3 placement 5 / 3 / 2${typeof mapHasHill !== "function" || mapHasHill(R.mapId || (typeof CURRENT_MAP_ID === "string" ? CURRENT_MAP_ID : "classic")) ? ` · Hill +${HILL_PTS_FINALE}` : ""} · Kingslayer +${KINGSLAYER_PTS}</p>` : dayNo >= KINGSLAYER_FROM_DAY ? `<p class="muted"><b>Kingslayer active:</b> +${KINGSLAYER_PTS} pts for destroying the leader's castle</p>` : ""}</div>
    <div class="row"><button class="btn wood" data-act="rrestart">Watch full replay</button>${isLive() ? "" : `<button class="btn" data-act="lab">Battle stats</button>`}<button class="btn wax" data-act="rexit">Back to planning</button></div></div>`;
}
function deploySheet(key) {
  const up = unplaced();
  return head(null, "Deploy Here", "Choose who takes this ground") + `<div class="body"><div class="wares">
    ${up.map(p => `<div class="ware"><img alt="" src="${pieceImg(p)}"><div class="nm"><span>${esc(pieceName(p))}</span></div><div class="ds">In reserve</div><button class="btn small wood" data-act="deploy" data-v="${p}" data-k="${key}" ${dis()}>Place here</button></div>`).join("")}</div></div>`;
}

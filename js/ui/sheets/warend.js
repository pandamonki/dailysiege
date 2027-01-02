// The end of a war: the ceremony (podium, final standings, war prizes, every lord's week), the war's highlight reel,
// the Muster Hall card that leads to them, and the hall of fame of past wars.
// When a war's 7th battle is fought the server opens registration for the next war (functions/lib/resolve.js endWar),
// so the finished war's battles arrive as LIVE.prevWar ({ war, battles }) from the backend.

const prevWar = () => {
  if (typeof LIVE === "object" && LIVE.prevWar && (LIVE.prevWar.summary || Object.keys(LIVE.prevWar.battles || {}).length)) return LIVE.prevWar;
  if (!isLive() && typeof S === "object" && S && S.pWarEnd && S.pHist && Object.keys(S.pHist).length) return { war: 1, battles: S.pHist, practice: true };
  return null;
};
const prevWarHasReplays = pw => !!(pw && !pw.practice && Object.values(pw.battles || {}).some(b => b && b.inputs));
const prevWarFinalKey = (pw, W) => {
  if (!pw || pw.practice || !pw.battles) return null;
  const days = (W && W.days && W.days.length ? W.days : pw.summary && Array.isArray(pw.summary.days) && pw.summary.days.length ? pw.summary.days : null);
  const k = (days ? days[days.length - 1] : null) || Object.keys(pw.battles).sort().pop();
  return k && pw.battles[k]?.inputs ? k : null;
};
const WAREND_SEEN = () => `ds.warend.${(window.DS && DS.gameId) || "local"}.${(prevWar() || {}).war || 0}`;
const warEndDue = () => { if (!prevWar() || (prevWar() || {}).practice || (sheet && (sheet.type === "warend" || sheet.type === "warcurtain")) || document.querySelector(".crowning") || mode !== "plan") return false; try { return !localStorage.getItem(WAREND_SEEN()); } catch (e) { return false; } };
// After the war's last battle a spoiler-free curtain opens first so the player can watch Day 7 unspoiled (or skip straight to results),
// and then the Crowning Ceremony plays before revealing the War Results.
function warReportFirst() {
  const pw = prevWar(), k = WAREND_SEEN() + ".r"; if (!pw || pw.practice) return false;
  try { if (localStorage.getItem(k)) return false; localStorage.setItem(k, "1"); } catch (e) { return false; }
  const last = Object.keys(pw.battles || {}).sort().pop(); if (!last || !pw.battles[last].results || pw.battles[last].day !== 7) return false;
  viewPrevWar(true); layoutFor(last); reportBack = last; sheet = { type: "warcurtain", id: last }; return true;
}
function warCurtainSheet() {
  const pw = prevWar();
  return head(null, "The final battle", pw ? `War ${pw.war} · Day 7 is fought` : "Day 7 is fought") + `<div class="body">
    <p>The seventh and final battle of the war has been fought. Watch the finale unspoiled before the crown is awarded, or skip straight to the results.</p>
    <div class="row" style="flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px">
      <button class="btn wax" data-act="warfinal">▶ Watch the final battle</button>
      <button class="btn wood" data-act="warfinalreel">Highlights</button>
      <button class="btn" data-act="warfinalrep">Skip to results</button>
    </div></div>`;
}
function openWarEnd(forceCrowning = false) {
  const pw = prevWar(); if (!pw) { sheet = { type: "warend" }; render(); return; }
  let first = forceCrowning; if (!first && !pw.practice) { try { first = !localStorage.getItem(WAREND_SEEN()); } catch (e) {} }
  if (!pw.practice) markWarEndSeen();
  if (first) { sheet = null; render(); warCrowning(pw, () => { sheet = { type: "warend" }; render(); }); return; }
  sheet = { type: "warend" }; render();
}
function markWarEndSeen() { try { localStorage.setItem(WAREND_SEEN(), "1"); } catch (e) {} }

function warPrizesFromRank(rank) {
  if (typeof buildWarPrizes === "function") {
    const byPid = Object.fromEntries(rank.map(p => [p.pid, p]));
    return buildWarPrizes(rank).map(pr => [pr.glyph, pr.title, byPid[pr.pid] || { pid: pr.pid, name: pr.name || "A lord" }, () => pr.text]);
  }
  const hasAfter3 = rank.some(p => (p.daily || []).length > 3);
  const through3 = {}; rank.forEach(p => { through3[p.pid] = (p.daily || []).slice(0, 3).reduce((a, b) => a + b, 0); });
  const r3 = Object.keys(through3).sort((a, b) => through3[b] - through3[a]), moved = {};
  rank.forEach((p, i) => { moved[p.pid] = hasAfter3 ? r3.indexOf(p.pid) - i : 0; });
  const top = (f, min = 1) => { const p = rank.slice().sort((a, b) => f(b) - f(a) || rank.indexOf(a) - rank.indexOf(b))[0]; return p && f(p) >= min ? p : null; };
  return [["👑", "Kingslayer", top(p => p.castles), p => `${p.castles} castle${p.castles === 1 ? "" : "s"} taken`],
    ["🎯", "Hero hunter", top(p => p.kills), p => `${p.kills} hero kill${p.kills === 1 ? "" : "s"}`], ["⚔", "Butcher", top(p => p.ukills), p => `${p.ukills} unit kill${p.ukills === 1 ? "" : "s"}`],
    ["🗡", "Oathbreaker", top(p => p.treachery), p => `${p.treachery} betrayal${p.treachery === 1 ? "" : "s"}`], ["🏆", "Day winner", top(p => p.wins), p => `${p.wins} day${p.wins === 1 ? "" : "s"} won`],
    ["⭐", "Best day", top(p => p.best), p => `${p.best} points in one battle`], ["🛡", "Survivor", top(p => p.survived), p => `hero alive at the end ${p.survived} time${p.survived === 1 ? "" : "s"}`],
    ["💰", "Treasurer", top(p => p.gold, 50), p => `${p.gold} gold from battles, contracts and bets`], ["📈", "Most improved", top(p => moved[p.pid]), p => `up ${moved[p.pid]} place${moved[p.pid] === 1 ? "" : "s"} since day 3`]].filter(x => x[2]);
}
// everything the ceremony shows: uses the fixed server-saved war summary when available so scores, colours,
// banners, names and prizes stay locked forever once the war ends, falling back to saved battles for practice wars
function warSummary(pw) {
  const saved = pw.summary || (!pw.practice && typeof LIVE === "object" && LIVE?.config?.hall?.find(h => h.war === pw.war)?.summary) || null;
  if (saved && Array.isArray(saved.rank) && saved.rank.length) {
    const days = Array.isArray(saved.days) ? saved.days.slice() : [];
    const rank = saved.rank.map(r => ({
      pid: r.pid, name: r.name, color: r.color || null, cls: r.cls || null, locked: true,
      daily: Array.isArray(r.daily) ? r.daily.slice() : [],
      pts: r.pts || 0, kills: r.kills || 0, ukills: r.ukills || 0, castles: r.castles || 0,
      gold: r.gold || 0, wins: r.wins || 0, best: r.best || 0, treachery: r.treachery || 0,
      survived: r.survived || 0, dmgH: r.dmgH || 0, dmgU: r.dmgU || 0, dmgC: r.dmgC || 0, hasDmg: !!r.hasDmg,
      ...(r.banner ? { banner: r.banner } : r.color ? { banner: { pat: "solid", em: "none", c1: r.color, c2: "#ecdcb4" } } : {}),
    }));
    const byPid = Object.fromEntries(rank.map(p => [p.pid, p]));
    const finalKey = days.length ? days[days.length - 1] : Object.keys(pw.battles || {}).sort().pop();
    const finalBattle = finalKey && pw.battles ? pw.battles[finalKey] : null;
    if (finalBattle && typeof endOfDayBuilds === "function") {
      (endOfDayBuilds(finalBattle) || []).forEach(q => {
        const p = byPid[q.pid]; if (!p) return;
        if (!p.color && q.color) p.color = q.color;
        if (!p.cls && q.cls) p.cls = q.cls;
        if (!p.name && q.name) p.name = q.name;
        if (!p.banner && q.banner) p.banner = q.banner;
        p.plan = q;
      });
    }
    const prizes = Array.isArray(saved.prizes) && saved.prizes.length
      ? saved.prizes.map(pr => [pr.glyph, pr.title, byPid[pr.pid] || { pid: pr.pid, name: pr.name || "A lord", locked: true }, () => pr.text])
      : warPrizesFromRank(rank);
    return { days, day: saved.day || days.length, rank, prizes, war: pw.war, locked: true };
  }
  const days = Object.keys(pw.battles || {}).sort(), per = {}, stats = {};
  days.forEach((d, di) => (pw.battles[d].results || []).forEach(r => {
    const p = per[r.pid] || (per[r.pid] = { pid: r.pid, name: r.name, color: r.color, cls: r.cls, daily: days.map(() => 0), pts: 0, kills: 0, ukills: 0, castles: 0, gold: 0, wins: 0, best: 0, treachery: 0, survived: 0, dmgH: 0, dmgU: 0, dmgC: 0, hasDmg: false });
    p.daily[di] = r.points || 0; p.pts += r.points || 0; p.kills += r.kills || 0; p.ukills += r.ukills || 0; p.castles += r.castles || 0; p.gold += pw.battles[d].gold?.[r.pid] ?? r.gold ?? 0;
    { const dm = dmgSplit(r); if (dm) { p.hasDmg = true; p.dmgH += dm.hero; p.dmgU += dm.unit; p.dmgC += dm.castle; } }
    if (r.place === 1) p.wins++; if ((r.points || 0) > p.best) p.best = r.points || 0; p.treachery += r.treachery || 0; if (r.survivor) p.survived++;
    if (r.color) p.color = r.color; if (r.cls) p.cls = r.cls;
    const s = stats[r.pid] || (stats[r.pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 });
    s.pts += r.points || 0; if (r.place === 1) s.wins += 1; s.castles += r.castles || 0; s.kills += r.kills || 0; s.dmg += r.dmg || 0; }));
  // saved results carry no colour or class: take them from each battle's plans (latest day wins, as heroes can change)
  days.forEach(d => { const pl = endOfDayBuilds(pw.battles[d]) || [];
    pl.forEach(q => { const p = per[q.pid]; if (!p) return; if (q.color) p.color = q.color; if (q.cls) p.cls = q.cls; if (q.name && q.name !== "A lord") p.name = q.name; if (q.banner) p.banner = q.banner; p.plan = q; }); }); // p.plan: their last battle's plan, for their build
  const rank = Object.values(per).sort((a, b) => typeof compareStandings === "function" ? compareStandings(a.pid, b.pid, stats, "war" + (pw.war || 1)) : (b.pts - a.pts || b.wins - a.wins || (a.pid < b.pid ? -1 : 1)));
  const day = days.length ? (pw.battles[days[days.length - 1]]?.day || days.length) : 0;
  return { days, day, rank, prizes: warPrizesFromRank(rank), war: pw.war };
}
const lordName = p => (p.pid === "you" || (typeof LIVE === "object" && LIVE.uid === p.pid))
  ? "You"
  : (p.locked && p.name && p.name !== "A lord" ? p.name : (typeof nameOf === "function" && LIVE.names && LIVE.names[p.pid] ? nameOf(p.pid) : p.name || "A lord"));
// a lord's week, opened from the final standings: tabs for their numbers, and their final build (skills, items, army, upgrades)
const WL_TABS = [["stats", "Stats"], ["skills", "Skills"], ["items", "Items"], ["army", "Army"], ["ups", "Upgrades"]];
function lordWeekHTML(p) {
  const tab = (sheet && sheet.ltab) || "stats", pl = p.plan, kit = pl ? heroKit(pl) : [];
  const tabs = `<div class="wtabs" role="tablist">${WL_TABS.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-act="wltab" data-v="${k}"${k !== "stats" && !pl ? " disabled" : ""}>${l}</button>`).join("")}</div>`;
  const tile = x => `<div class="irow ab"><img alt="" src="${x.img}"><span><b>${esc(x.name)}</b><small class="muted">${esc(x.desc)}</small></span><small>${esc(x.sub)}</small></div>`;
  let body = "";
  if (tab === "stats" || !pl) body = `${worthStatsHTML(planWorth(pl), p.hasDmg ? { hero: p.dmgH, unit: p.dmgU, castle: p.dmgC } : null)}
      <div class="wgrid"><div><span>Days won</span><b>${p.wins}</b></div><div><span>Best day</span><b>${p.best} pts</b></div><div><span>Hero kills</span><b>${p.kills}</b></div><div><span>Unit kills</span><b>${p.ukills}</b></div><div><span>Castles taken</span><b>${p.castles}</b></div><div><span>Battle gold</span><b>${p.gold}g</b></div>${p.survived ? `<div><span>Survived</span><b>${p.survived}×</b></div>` : ""}${p.treachery ? `<div><span>Betrayals</span><b>${p.treachery}</b></div>` : ""}</div>
      <div class="wdays">${p.daily.map((v, k) => `<span><small>Day ${k + 1}</small><b>${v}</b></span>`).join("")}</div>`;
  else if (tab === "skills") body = kit.filter(x => !x.item).map(tile).join("") || `<p class="muted">No skills learned.</p>`;
  else if (tab === "items") body = (kit.filter(x => x.item).map(tile).join("") || `<p class="muted">No items.</p>`) + packedItemHTML(pl.rapierPack);
  else if (tab === "army") body = armyListHTML(pl);
  else body = upgradesListHTML(pl);
  return `<div class="wdet wl">${tabs}<div class="wtab-body insp">${pl && tab !== "stats" ? `<p class="muted wnote">After the final battle${pl.level ? `, hero level ${pl.level}` : ""}.</p>` : ""}${body}</div></div>`;
}
function warRosterOrder(pw, W) {
  const rankIds = W.rank.map(p => p.pid);
  const rankSet = new Set(rankIds);
  let base = null;
  if (pw && pw.practice && typeof BOTS !== "undefined" && Array.isArray(BOTS)) {
    base = ["you", ...BOTS.map(b => b.id)];
  } else if (pw && Array.isArray(pw.order) && pw.order.length) {
    base = pw.order;
  } else if (pw && pw.summary && Array.isArray(pw.summary.order) && pw.summary.order.length) {
    base = pw.summary.order;
  } else if (pw && pw.battles && W.days && W.days.length) {
    const first = pw.battles[W.days[0]];
    if (first && Array.isArray(first.order) && first.order.length) base = first.order;
    else if (first && first.inputs && Array.isArray(first.inputs.plans) && first.inputs.plans.length) base = first.inputs.plans.map(p => p.pid);
  }
  if (!base && !pw?.practice && typeof LIVE === "object" && LIVE && typeof wRoster === "function" && pw?.week) {
    base = wRoster(LIVE, pw.week).map(p => p.uid);
  }
  if (!base) return rankIds;
  const seen = new Set();
  const out = [];
  for (const id of base) {
    if (rankSet.has(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  for (const id of rankIds) {
    if (!seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}
function warEndSheet() {
  const pw = prevWar(); if (!pw) return head(null, "The war", "") + `<div class="body"><p class="muted">No finished war to show yet.</p></div>`;
  if (!pw.practice) markWarEndSeen();
  const W = warSummary(pw), [a, b, c] = W.rank, open = sheet.lord, max = Math.max(1, ...W.rank.flatMap(p => p.daily));
  const hallEntry = !pw.practice && typeof LIVE === "object" && LIVE && LIVE.config && Array.isArray(LIVE.config.hall) ? LIVE.config.hall.find(h => h.war === W.war) : null;
  const bronPid = hallEntry && hallEntry.bronson ? hallEntry.bronson.pid : (W.rank.length >= 2 && W.rank.some(p => p.pts > 0) ? W.rank[W.rank.length - 1].pid : null);
  const step = (p, place) => p ? `<div class="pod pod${place}"><img class="pdh" alt="" src="${spriteURL("c-" + (p.cls || "warrior"), p.color)}"><b>${esc(lordName(p))}</b><small>${p.pts} pts${!pw.practice && WAR_PTS[place - 1] ? ` · +${WAR_PTS[place - 1]} war pt${WAR_PTS[place - 1] === 1 ? "" : "s"}` : ""}</small><div class="pdb" style="--c:${p.color || "#888"}"><span>${place}</span></div></div>` : `<div class="pod pod${place} empty"></div>`;
  const row = (p, i) => `<button class="wrow${open === p.pid ? " on" : ""}${p.pid === LIVE.uid || p.pid === "you" ? " me" : ""}" data-act="wlord" data-v="${esc(p.pid)}"><span class="rk">${i + 1}</span>${crestMark(p.pid, p.color || "#888", "bcrest", p.locked ? (p.banner || (typeof defaultBanner === "function" ? defaultBanner() : null)) : ((p.plan && p.plan.banner) || p.banner))}<span class="nm"><b>${esc(lordName(p))}${p.pid === bronPid ? `<span class="lordtag bronson" title="Finished with the Bronson title${pw.practice ? "" : " (+1 Bronson Hall of Fame pt)"}">BRONSON</span>` : ""}</b><small>${p.cls ? esc(CLASSES[p.cls].name) : ""}${p.pid === bronPid && !pw.practice ? " · +1 Bronson pt" : ""}</small></span>
      <span class="spark">${p.daily.map(v => `<i style="height:${Math.max(6, Math.round(v / max * 100))}%" title="${v}"></i>`).join("")}</span><span class="pt">${p.pts}</span></button>
    ${open === p.pid ? lordWeekHTML(p) : ""}`;
  const modeId = (pw.summary && pw.summary.modeId) || (!pw.practice && LIVE?.config?.modeId) || (pw.practice && S?.pMode) || "classic";
  const byPid = Object.fromEntries(W.rank.map(p => [p.pid, p]));
  const rosterIds = warRosterOrder(pw, W);
  const tGroups = typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(rosterIds, modeId, pid => byPid[pid] && lordName(byPid[pid])) : null;
  const teamRank = tGroups ? tGroups.map(g => {
    const mems = g.pids.map(id => byPid[id]).filter(Boolean).sort((a, b) => (b.pts || 0) - (a.pts || 0));
    const pts = mems.reduce((s, p) => s + (p.pts || 0), 0);
    return { ...g, mems, pts, mine: g.pids.includes(LIVE.uid) || g.pids.includes("you") };
  }).filter(t => t.mems.length).sort((a, b) => b.pts - a.pts) : null;
  const winTeam = teamRank && teamRank[0] ? teamRank[0] : null;
  const ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  const day = W.day || (W.days.length && pw.battles?.[W.days[W.days.length - 1]]?.day);
  const hasReplays = prevWarHasReplays(pw), hasFinal = !!prevWarFinalKey(pw, W);
  const podiumHTML = winTeam
    ? `<div class="tgrp-podium" style="--tc:${winTeam.col}">
        <div class="tgrp-podium-hd">${crestSVG([winTeam.col], winTeam.animal, 30, null, true)}<div><b>${esc(winTeam.name)} · Victors</b><div class="muted">${winTeam.pts} team points</div></div></div>
        <div class="tgrp-podium-mems">${winTeam.mems.map(p => `<div class="tmem"><img alt="" src="${spriteURL("c-" + (p.cls || "warrior"), p.color)}"><b>${esc(lordName(p))}</b><small>${p.pts} pts</small></div>`).join("")}</div>
      </div>`
    : `<div class="podium">${step(b, 2)}${step(a, 1)}${step(c, 3)}</div>`;
  const standingsHTML = teamRank
    ? teamRank.map((t, ti) => `<div class="tgrp${t.mine ? " mine" : ""}" style="--tc:${t.col}">
        <div class="tgrp-hd"><span class="ord">${ord(ti + 1)}</span>${crestSVG([t.col], t.animal, 24, null, true)}<div class="tgrp-nm"><b>${esc(t.name)}${ti === 0 ? ` <span class="tgrp-win">Victors</span>` : ""}</b><small>${t.mems.length} lords</small></div><span class="pts">${t.pts}<small>pts</small></span></div>
        <div class="tgrp-mems">${t.mems.map((p, i) => row(p, i)).join("")}</div>
      </div>`).join("")
    : W.rank.map(row).join("");
  const subTitle = winTeam ? `${esc(winTeam.name)} take the crown with ${winTeam.pts} points` : (a ? `${esc(lordName(a))} takes the crown with ${a.pts} points` : "");
  return head(null, pw.practice ? "Practice war is won" : day && day < 7 ? `War ${W.war} ended on Day ${day}` : `War ${W.war} is won`, subTitle) + `<div class="body warend">
    ${podiumHTML}
    <div class="row wbtns"><button class="btn wax" data-act="warcrown">👑 Crowning</button><button class="btn wood" data-act="sharewar">Share the war</button>${hasReplays ? `<button class="btn wax" data-act="warreel">Top 5 moments</button>${hasFinal ? `<button class="btn wood" data-act="warfinal">Watch the final battle</button>` : ""}` : ""}</div>
    <div class="sec tight"><h3>${teamRank ? "Final team standings" : "Final standings"}</h3>${standingsHTML}</div>
    ${W.prizes.length ? `<div class="sec tight"><h3>War prizes</h3><div class="prizes">${W.prizes.map(([g, t, p, f]) => `<div class="prize"><span class="pg">${g}</span><span><b>${t}</b><small>${esc(lordName(p))} · ${esc(f(p))}</small></span></div>`).join("")}</div></div>` : ""}
    <div class="row">${pw.practice ? `<button class="btn wax" data-act="practiceagain">Restart practice</button><button class="btn" data-act="close">Close</button>` : `<button class="btn" data-act="open" data-v="hall">Hall of fame</button><button class="btn wax" data-act="close">${inLobby() ? "To the Muster Hall" : "Close"}</button>`}</div></div>`;
}
// The crowning: the war's grand finale, played once when the war results first open (and again from the Crowning button).
// Every other lord bows in a line below a podium; trumpets; a bronze crown lands on 3rd, silver on 2nd, then after a drum roll
// the big gold crown on 1st with confetti and the winner's victory taunt. Each cheers when crowned; once the gold crown is on,
// the winner dances and 2nd and 3rd shake their heads.
const CROWN_SVG = (fill, dark, gem) => `<svg viewBox="0 0 40 28" aria-hidden="true"><path d="M3 25 L1 7 L11 15 L20 2 L29 15 L39 7 L37 25 Z" fill="${fill}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/><rect x="3" y="21" width="34" height="5" rx="1.5" fill="${dark}"/><circle cx="20" cy="15" r="3" fill="${gem}" stroke="${dark}" stroke-width="1"/><circle cx="11" cy="19" r="2" fill="#5aa0d8"/><circle cx="29" cy="19" r="2" fill="#47b04b"/><circle cx="1.5" cy="7" r="1.8" fill="${fill}" stroke="${dark}"/><circle cx="20" cy="2" r="1.8" fill="${fill}" stroke="${dark}"/><circle cx="38.5" cy="7" r="1.8" fill="${fill}" stroke="${dark}"/></svg>`;
const CROWNS = [CROWN_SVG("#f4c430", "#7a5208", "#d4402f"), CROWN_SVG("#d8dde3", "#5c6670", "#5aa0d8"), CROWN_SVG("#cd7f32", "#5a3410", "#47b04b")];
function warCrowning(pw, done) {
  pw = pw || prevWar(); if (!pw || document.querySelector(".crowning")) { if (done) done(); return; }
  const W = warSummary(pw), [a, b, c] = W.rank, rest = W.rank.slice(3), fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const last = W.days.length && pw.battles ? pw.battles[W.days[W.days.length - 1]] : null, plans = (last && last.inputs && last.inputs.plans) || [];
  const R = { meta: W.locked ? W.rank.map(p => ({ kind: "castle", pid: p.pid, banner: p.banner || (plans.find(q => q.pid === p.pid) || {}).banner || null })) : plans.length ? plans.map(p => ({ kind: "castle", pid: p.pid, banner: p.banner })) : W.rank.map(p => ({ kind: "castle", pid: p.pid, banner: p.banner || (typeof LIVE === "object" && LIVE?.players?.[p.pid]?.state?.banner) })) }, taunt = a ? tauntOf(R, a.pid, "tv") : "";
  const hero = (p, cls) => `<img class="${cls}" alt="" src="${spriteURL("c-" + (p.cls || "warrior"), p.color || "#888")}">`;
  const step = (p, place) => p ? `<div class="cr-pod cr-p${place}" data-place="${place}"><div class="cr-who"><span class="cr-crown">${CROWNS[place - 1]}</span>${hero(p, "cr-hero")}</div><div class="cr-step" style="--c:${p.color || "#888"}"><b>${place}</b><small>${esc(lordName(p))}</small><em>${p.pts} pts</em></div></div>` : `<div class="cr-pod cr-p${place} empty"></div>`;
  const modeId = (pw.summary && pw.summary.modeId) || (!pw.practice && LIVE?.config?.modeId) || (pw.practice && S?.pMode) || "classic";
  const byPid = Object.fromEntries(W.rank.map(p => [p.pid, p]));
  const rosterIds = warRosterOrder(pw, W);
  const tGroups = typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(rosterIds, modeId, pid => byPid[pid] && lordName(byPid[pid])) : null;
  const teamRank = tGroups ? tGroups.map(g => {
    const mems = g.pids.map(id => byPid[id]).filter(Boolean).sort((a, b) => (b.pts || 0) - (a.pts || 0));
    const pts = mems.reduce((s, p) => s + (p.pts || 0), 0);
    return { ...g, mems, pts };
  }).filter(t => t.mems.length).sort((a, b) => b.pts - a.pts) : null;
  const winTeam = teamRank && teamRank[0] ? teamRank[0] : null;
  const el = document.createElement("div"); el.className = "crowning";
  if (winTeam) {
    const others = teamRank.slice(1).flatMap(t => t.mems);
    el.innerHTML = `<canvas class="confetti"></canvas><div class="cr-rays"></div><div class="cr-box">
      <div class="cr-t">War ${W.war} is won</div><div class="cr-s">All hail ${esc(winTeam.name)}!</div>
      ${taunt ? `<div class="vbubble cr-bubble">${esc(taunt)}</div>` : ""}
      <div class="cr-podium"><div class="cr-pod cr-p1" data-place="1" style="flex:1;max-width:none"><div class="cr-who cr-team"><span class="cr-crown">${CROWNS[0]}</span>${winTeam.mems.map(p => hero(p, "cr-hero")).join("")}</div><div class="cr-step" style="--c:${winTeam.col}"><b>${esc(winTeam.name)}</b><small>${winTeam.mems.map(p => esc(lordName(p))).join(" · ")}</small><em>${winTeam.pts} team pts</em></div></div></div>
      ${others.length ? `<div class="cr-court">${others.map((p, i) => `<span class="cr-bow" style="--d:${(i * .12).toFixed(2)}s" title="${esc(lordName(p))}">${hero(p, "cr-hero")}<small>${esc(lordName(p))}</small></span>`).join("")}</div>` : ""}
      <button class="btn wax" id="crgo">Continue →</button></div>`;
  } else {
    el.innerHTML = `<canvas class="confetti"></canvas><div class="cr-rays"></div><div class="cr-box">
      <div class="cr-t">War ${W.war} is won</div><div class="cr-s">All hail ${a ? esc(lordName(a)) : "the victor"}!</div>
      ${taunt ? `<div class="vbubble cr-bubble">${esc(taunt)}</div>` : ""}
      <div class="cr-podium">${step(b, 2)}${step(a, 1)}${step(c, 3)}</div>
      ${rest.length ? `<div class="cr-court">${rest.map((p, i) => `<span class="cr-bow" style="--d:${(i * .12).toFixed(2)}s" title="${esc(lordName(p))}">${hero(p, "cr-hero")}<small>${esc(lordName(p))}</small></span>`).join("")}</div>` : ""}
      <button class="btn wax" id="crgo">Continue →</button></div>`;
  }
  document.body.appendChild(el);
  let alive = true; const timers = [], at = (ms, f) => timers.push(setTimeout(() => { if (alive) f(); }, fast ? Math.min(ms, 300) : ms));
  const pod = n => el.querySelector(`.cr-p${n}`);
  const crown = (n, sfx) => { const p = pod(n); if (!p || p.classList.contains("empty")) return; p.classList.add("crowned", "cheer"); try { sting(sfx || "crown"); } catch (e) {} at(1100, () => p.classList.remove("cheer")); };
  // confetti, kept for the gold crown
  const cv = el.querySelector("canvas"), cx = cv.getContext && cv.getContext("2d"); let P = [];
  const burst = () => { if (!cx) return; cv.width = innerWidth; cv.height = innerHeight; P = Array.from({ length: 220 }, () => ({ x: cv.width / 2 + (Math.random() - .5) * 120, y: cv.height * .35, vx: (Math.random() - .5) * 14, vy: -6 - Math.random() * 10, s: 4 + Math.random() * 6, a: Math.random() * 6, col: ["#f4c430", "#d4402f", "#47b04b", "#5aa0d8", "#fff", "#cd7f32"][Math.floor(Math.random() * 6)] }));
    (function frame() { if (!alive || !el.isConnected) return; cx.clearRect(0, 0, cv.width, cv.height); P.forEach(q => { q.vy += .25; q.vx *= .99; q.x += q.vx + Math.sin(q.a += .08); q.y += Math.min(q.vy, 5); if (q.y > cv.height + 10) { q.y = -10; q.x = Math.random() * cv.width; q.vy = 2; q.vx = 0; } cx.fillStyle = q.col; cx.fillRect(q.x, q.y, q.s, q.s * .6); }); requestAnimationFrame(frame); })(); };
  try { sting("fanfare"); } catch (e) {}
  el.classList.add("bowing");
  at(1700, () => crown(3));
  at(3300, () => crown(2));
  at(4700, () => { el.classList.add("roll"); try { sting("drumroll"); } catch (e) {} });
  at(6300, () => { el.classList.remove("roll"); crown(1); el.classList.add("won"); burst(); try { sting("win"); } catch (e) {} });
  at(7600, () => { try { sting("groan"); } catch (e) {} });
  const finish = () => { if (!alive) return; alive = false; timers.forEach(clearTimeout); el.remove(); if (done) done(); };
  el.querySelector("#crgo").addEventListener("click", finish);
}
function hallEntryVisual(h, pid) {
  if (!h || !pid) return null;
  const fromRank = h.summary && Array.isArray(h.summary.rank) ? h.summary.rank.find(r => r && r.pid === pid) : null;
  const fromTop = Array.isArray(h.top) ? h.top.find(t => t && t.pid === pid) : null;
  const fromBron = h.bronson && h.bronson.pid === pid ? h.bronson : null;
  const color = (fromTop && fromTop.color) || (fromBron && fromBron.color) || (fromRank && fromRank.color) || null;
  const banner = (fromTop && fromTop.banner) || (fromBron && fromBron.banner) || (fromRank && fromRank.banner) || null;
  return color || banner ? { color, banner } : null;
}
function latestFrozenHallVisual(pid) {
  const H = (typeof LIVE === "object" && LIVE && LIVE.config && Array.isArray(LIVE.config.hall)) ? LIVE.config.hall : [];
  for (let i = H.length - 1; i >= 0; i--) {
    const v = hallEntryVisual(H[i], pid);
    if (v) return v;
  }
  return null;
}
function hallBannerHTML(pid, fallbackIdx, frozen) {
  if (typeof bannerURL !== "function") return "";
  const defBan = typeof defaultBanner === "function" ? defaultBanner() : null;
  // Specific past-war rows always use that war's locked colour & banner so later changes never alter history.
  if (frozen && (frozen.color || frozen.banner)) {
    const ban = frozen.banner || defBan;
    const col = frozen.color || (frozen.banner && frozen.banner.c1) || "#888";
    return `<img class="bmini" alt="" src="${bannerURL(ban, col, 48, 64)}">`;
  }
  const isMe = typeof LIVE === "object" && LIVE && pid === LIVE.uid;
  const pl = typeof LIVE === "object" && LIVE && LIVE.players && LIVE.players[pid];
  const tc = typeof teamColours === "function" ? teamColours() : null;
  const hist = latestFrozenHallVisual(pid);
  const st = isMe && typeof S === "object" && S ? S : (pl && pl.state) || {};
  const liveCol = isMe && typeof MY_COLOR === "string" ? MY_COLOR : (tc && tc[pid]) || null;
  const ban = (liveCol ? st.banner : (hist && hist.banner) || st.banner) || defBan;
  const col = liveCol
    || (hist && (hist.color || (hist.banner && hist.banner.c1)))
    || (st.banner && st.banner.c1)
    || (typeof SEAT_COLORS !== "undefined" ? SEAT_COLORS[(fallbackIdx || 0) % SEAT_COLORS.length] : "#888");
  return `<img class="bmini" alt="" src="${bannerURL(ban, col, 48, 64)}">`;
}
const hallCrown = rk => typeof rankCrownSVG === "function" ? rankCrownSVG(rk) : ["🥇", "🥈", "🥉"][rk - 1] || "";
// Overall standings across wars: 3 pts for 1st, 2 for 2nd, 1 for 3rd
function latestHallEntry() {
  const H = (typeof LIVE === "object" && LIVE && LIVE.config && Array.isArray(LIVE.config.hall)) ? LIVE.config.hall : [];
  if (!H.length) return null;
  const pw = typeof prevWar === "function" ? prevWar() : null;
  return (pw && H.find(h => h.war === pw.war)) || H[H.length - 1];
}
function campaignBoardRowsHTML(rows, latest = latestHallEntry()) {
  const king = rows.length && rows[0].pts > 0 ? rows[0].pid : null;
  const gains = {};
  if (latest && Array.isArray(latest.top)) latest.top.slice(0, 3).forEach((t, i) => { if (t && t.pid && WAR_PTS[i]) gains[t.pid] = WAR_PTS[i]; });
  return `<div class="campboard"><div class="camphead bron"><span></span><span></span><span>Lord</span><span>Pts</span></div>${rows.map((r, i) => {
    const label = r.pid === LIVE.uid ? "You" : (typeof isLive === "function" && isLive() && LIVE.players && LIVE.players[r.pid] ? nameOf(r.pid) : r.name);
    const gain = gains[r.pid] || 0;
    return `<div class="camprow bron${r.pid === LIVE.uid ? " me" : ""}"><span class="rk">${i + 1}</span>${hallBannerHTML(r.pid, i)}<span class="cnm"><b>${esc(label)}</b>${r.pid === king ? `<span class="lordtag king" title="Overall leader across wars">KING</span>` : ""}</span><span class="cpts">${r.pts}${gain ? `<span class="cgain">+${gain}</span>` : ""}</span></div>`;
  }).join("")}</div>`;
}
const BRONSON_SVG = `<svg class="bron-ico" viewBox="0 0 28 24" aria-hidden="true"><g transform="rotate(-9 14 13)"><path d="M4 19 L2 7 L9 12 L14 4 L19 11 L26 6 L24 19 Z" fill="#c47a34" stroke="#4f2608" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 18 L2.8 8.2 L9 12.6 L13.4 5.6 L13 18 Z" fill="#e8ac64" opacity=".65"/><path d="M14.2 5.4 L19 11.6 L25.2 7.2 L23.4 18 L14 18 Z" fill="#8f4e18" opacity=".45"/><path d="M14 5.5 L12.6 10.2 L14.8 12.2 L13.3 16.2" fill="none" stroke="#4f2608" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="17" width="20" height="3.6" rx="1.2" fill="#63340f" stroke="#3d1d05" stroke-width="1"/><circle cx="14" cy="18.8" r="1.1" fill="#e8ac64"/><circle cx="2" cy="7" r="1.5" fill="#e8ac64" stroke="#4f2608" stroke-width="1"/><circle cx="14" cy="4" r="1.5" fill="#e8ac64" stroke="#4f2608" stroke-width="1"/><circle cx="26" cy="6" r="1.5" fill="#c47a34" stroke="#4f2608" stroke-width="1"/></g></svg>`;
function bronsonBoardRowsHTML(rows, latest = latestHallEntry()) {
  const top = rows.length && rows[0].pts > 0 ? rows[0].pid : null;
  const bronPid = latest && latest.bronson ? latest.bronson.pid : null;
  return `<div class="campboard"><div class="camphead bron"><span></span><span></span><span>Lord</span><span>Pts</span></div>${rows.map((r, i) => {
    const label = r.pid === LIVE.uid ? "You" : (typeof isLive === "function" && isLive() && LIVE.players && LIVE.players[r.pid] ? nameOf(r.pid) : r.name);
    const gain = bronPid && r.pid === bronPid ? 1 : 0;
    return `<div class="camprow bron${r.pid === LIVE.uid ? " me" : ""}"><span class="rk">${i + 1}</span>${hallBannerHTML(r.pid, i)}<span class="cnm"><b>${esc(label)}</b>${r.pid === top ? `<span class="lordtag bronson" title="Most Bronson finishes across wars">BRONSON</span>` : ""}</span><span class="cpts">${r.pts}${gain ? `<span class="cgain">+${gain}</span>` : ""}</span></div>`;
  }).join("")}</div>`;
}
function campaignStandingsCardHTML() {
  const rows = campaignStandings(), bronsons = typeof bronsonStandings === "function" ? bronsonStandings() : [];
  if (!rows.length && !bronsons.length) return "";
  const n = ((LIVE && LIVE.config && LIVE.config.hall) || []).length;
  return (rows.length ? `<div class="lbox campcard"><h3>${hallCrown(1)} Overall standings <small class="muted">· ${n} war${n === 1 ? "" : "s"} · 3 / 2 / 1 pts</small></h3>${campaignBoardRowsHTML(rows)}</div>` : "")
    + (bronsons.length ? `<div class="lbox campcard"><h3>${BRONSON_SVG} Bronson Hall of Fame <small class="muted">· 1 pt per war</small></h3>${bronsonBoardRowsHTML(bronsons)}</div>` : "");
}
function hallLifetimeHTML(stats, statMode) {
  if (!stats.length) return "";
  const avg = statMode === "avg";
  const fmtDmg = v => v >= 1000000 ? (v / 1000000).toFixed(1) + "M" : v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(Math.round(v || 0));
  return `<div class="sec tight">
    <div class="hof-hd"><h3>📊 Lifetime stats</h3><div class="hof-tabs"><button class="btn small${!avg ? " wax" : ""}" data-act="hallmode" data-v="total">Totals</button><button class="btn small${avg ? " wax" : ""}" data-act="hallmode" data-v="avg">Avg / match</button></div></div>
    <div class="hof-stats">
      <div class="hof-row hof-head"><span>Lord</span><span>W/M</span><span>K/D</span><span>♜</span><span>💥</span><span>Pts</span></div>
      ${stats.map((s, i) => {
        const label = s.pid === LIVE.uid ? "You" : (typeof isLive === "function" && isLive() && LIVE.players && LIVE.players[s.pid] ? nameOf(s.pid) : s.name);
        return `<div class="hof-row${s.pid === LIVE.uid ? " me" : ""}">
          <span class="hof-nm">${hallBannerHTML(s.pid, i)}<b>${esc(label)}</b></span>
          <span>${s.wars}/${s.matches || s.wars}</span>
          <span>${avg ? `${s.avgKills}/${s.avgDeaths}` : `${s.kills}/${s.deaths}`}</span>
          <span>${avg ? s.avgCastles : s.castles}</span>
          <span>${fmtDmg(avg ? s.avgDmg : s.dmg)}</span>
          <b>${avg ? s.avgPts : s.pts}</b>
        </div>`;
      }).join("")}
    </div>
    <p class="muted legend">W/M Wars/Matches · K/D Hero Kills/Deaths · ♜ Castles razed · 💥 Total damage</p>
  </div>`;
}
// past wars: the top three and Bronson holder of every war this game has fought (kept by the server in the game's settings)
function hallSheet() {
  const H = ((LIVE && LIVE.config && LIVE.config.hall) || []).slice().reverse(), overall = campaignStandings(), bronsons = typeof bronsonStandings === "function" ? bronsonStandings() : [];
  const life = typeof hallLifetimeStats === "function" ? hallLifetimeStats() : [];
  const statMode = (sheet && sheet.statMode) || "total";
  return head(null, "Hall of fame", H.length ? `${H.length} war${H.length === 1 ? "" : "s"} fought` : "No war has ended yet") + `<div class="body">
    ${overall.length ? `<div class="sec tight"><h3>${hallCrown(1)} Overall standings <small class="muted">· 3 / 2 / 1 pts per war</small></h3>${campaignBoardRowsHTML(overall)}</div>` : ""}
    ${hallLifetimeHTML(life, statMode)}
    ${bronsons.length ? `<div class="sec tight"><h3>${BRONSON_SVG} Bronson Hall of Fame <small class="muted">· 1 pt per war</small></h3>${bronsonBoardRowsHTML(bronsons)}</div>` : ""}
    ${H.length ? H.map(h => `<div class="hall"><h3>${h.frontName ? `${esc(h.frontName)} · ` : ""}War ${h.war}<small>${new Date(h.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small></h3>
      ${(h.top || []).map((t, i) => `<div class="hrow${t.pid === LIVE.uid ? " me" : ""}"><span class="hrk">${hallCrown(i + 1)}</span>${hallBannerHTML(t.pid, i, hallEntryVisual(h, t.pid))}<span class="hnm"><b>${esc(t.pid === LIVE.uid ? "You" : t.name)}</b></span><span class="hpts">${t.pts} pts${WAR_PTS[i] ? `<span class="hgain">+${WAR_PTS[i]}</span>` : ""}</span></div>`).join("")}
      ${h.bronson ? `<div class="hrow hbron${h.bronson.pid === LIVE.uid ? " me" : ""}"><span class="hrk">${BRONSON_SVG}</span>${hallBannerHTML(h.bronson.pid, 3, hallEntryVisual(h, h.bronson.pid))}<span class="hnm"><b>${esc(h.bronson.pid === LIVE.uid ? "You" : h.bronson.name)}</b><span class="lordtag bronson">BRONSON</span></span><span class="hpts">${h.bronson.pts} pts<span class="hgain">+1</span></span></div>` : ""}</div>`).join("")
      : `<p class="muted">When a war ends with results, its winners and Bronson title holder are written here.</p>`}
    ${prevWar() ? `<div class="row"><button class="btn wood" data-act="open" data-v="warend">Last war's ceremony</button></div>` : ""}</div>`;
}
// the post-war card for the war that just ended
function warEndCardHTML() {
  const pw = prevWar(); if (!pw) return ""; const W = warSummary(pw), hasReplays = prevWarHasReplays(pw);
  const hallEntry = !pw.practice && typeof LIVE === "object" && LIVE?.config?.hall?.find(h => h.war === W.war);
  const top0 = hallEntry && Array.isArray(hallEntry.top) && hallEntry.top[0];
  // Before an older war's summary is backfilled, fall back to the server-recorded hall winner if the 10-day window clipped battles.
  const a = !W.locked && top0 && (!W.rank[0] || top0.pts > W.rank[0].pts)
    ? { pid: top0.pid, name: top0.name, pts: top0.pts, locked: true }
    : W.rank[0];
  return `<div class="lbox warcard"><h3>⚔ War ${W.war} is over</h3><p>${a ? `<b>${esc(lordName(a))}</b> won with ${a.pts} points.` : ""}</p>
    <div class="row"><button class="btn wax" data-act="open" data-v="warend">The ceremony</button>${hasReplays ? `<button class="btn wood" data-act="warreel">▶ Highlights</button>` : ""}</div></div>`;
}

// ----- watching the finished war: its battles belong to the last war, so the game looks at that war while the replay plays -----
let WAR_VIEW = null; // { cfg, battles, days, i, reel } while a finished war's battle is on screen
function viewPrevWar(on) {
  const pw = prevWar();
  if (on && pw && !WAR_VIEW) { const days = Object.keys(pw.battles || {}).sort(), b0 = days.length && pw.battles[days[0]];
    if (!b0) return;
    WAR_VIEW = { cfg: LIVE.config, battles: LIVE.battles, map: currentMap() };
    LIVE.config = Object.assign({}, LIVE.config, { lobby: false, lobbyEnds: null, startDate: b0.week || days[0], war: pw.war, planDay: addDays(days[days.length - 1], 1) }); LIVE.battles = pw.battles; }
  else if (!on && WAR_VIEW) { const m = WAR_VIEW.map; LIVE.config = WAR_VIEW.cfg; LIVE.battles = WAR_VIEW.battles; WAR_VIEW = null; WAR_REEL = null;
    restoreMap(m); }
}
function currentMap() {
  return { N, castle: CASTLE, rivals: RIVALS, rwalls: RWALLS, rarmy: RARMY, v2: ZONE_V2, mapId: typeof CURRENT_MAP_ID !== "undefined" ? CURRENT_MAP_ID : "classic" };
}
function restoreMap(m) {
  RIVALS = m.rivals; RWALLS = m.rwalls; RARMY = m.rarmy;
  applyLayout(m.N, m.castle, RIVALS.map(r => r.pos), m.v2, { planning: false, mapId: m.mapId || "classic" });
}
function layoutFor(dayKey, battle = LIVE.battles[dayKey]) { // the map as it stood for that battle, from its saved castles
  const s = battle?.inputs; if (!s) return;
  const mine = s.plans.find(p => p.pid === LIVE.uid) || s.plans[0];
  RWALLS = []; RARMY = []; RIVALS = s.plans.filter(p => p !== mine).map(p => ({ id: p.pid, name: nameOf(p.pid), pos: p.castle, color: p.color, banner: p.banner, cls: p.cls, trust: "Unknown" }));
  applyLayout(s.N, mine.castle, RIVALS.map(r => r.pos), true, { planning: false, mapId: s.mapId || "classic" });
}
function watchPrevBattle(dayKey, how) { viewPrevWar(true); const lb = document.getElementById("lobby"); if (lb) lb.hidden = true; return watchLiveBattle(dayKey, how); }
function endPrevView() { if (!WAR_VIEW) return; viewPrevWar(false); const lb = document.getElementById("lobby"); if (lb) lb.hidden = false; liveChanged(); } // catch up on anything that changed while it played
// Rank the saved daily clips without running any battles or switching maps.
let WAR_REEL = null;
const WAR_REEL_TOP = 5;
function warMoments(days) {
  const all = days.flatMap((d, i) => (LIVE.battles[d].moments || []).map(({ kind, t, score }) =>
    ({ d, kind, t, s: kind === "winner" ? (i === days.length - 1 ? 98 : 70) : score })));
  const per = {}, top = [];
  all.sort((a, b) => b.s - a.s || (a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t)).forEach(m => { if (top.length >= WAR_REEL_TOP || (per[m.kind] || 0) >= 2) return; per[m.kind] = (per[m.kind] || 0) + 1; top.push(m); });
  return top;
}
function startWarReel() {
  if (WAR_REEL) return;
  const pw = prevWar(); if (!pw) return; const days = Object.keys(pw.battles || {}).sort().filter(d => pw.battles[d].inputs);
  if (!days.length) { toast("Battle recordings are only kept for 10 days."); return; }
  viewPrevWar(true);
  const top = warMoments(days), use = days.filter(d => top.some(m => m.d === d));
  if (!use.length) { endPrevView(); toast("Nothing big happened in this war."); return; }
  // Loading a clip can take a network round trip. Keep planning pop-ups out until playback starts.
  sheet = null; mode = "battle"; WAR_REEL = { days: use, i: 0, top }; watchPrevBattle(use[0], "reel");
}
function warReelNext() { // called when one day's reel ends
  const r = WAR_REEL; if (!r) return false; r.i++;
  if (r.i >= r.days.length) { WAR_REEL = null; mode = "plan"; replay = null; endPrevView(); sheet = { type: "warend" }; render(); return true; }
  replay = null; mode = "battle"; watchLiveBattle(r.days[r.i], "reel"); return true;
}
// a day's reel inside the war reel keeps only the moments picked for the war's top five
function warReelClips(clips) {
  if (!WAR_REEL) return clips; const d = WAR_REEL.days[WAR_REEL.i], want = (WAR_REEL.top || []).filter(m => m.d === d);
  return clips.filter(c => want.some(m => m.kind === c.h.kind && Math.abs(m.t - c.h.t) < .01)).sort((a, b) => a.a - b.a);
}

Object.assign(A, {
  wlord: v => { sheet.lord = sheet.lord === v ? null : v; },
  wltab: v => { sheet.ltab = v; },
  warreel: () => startWarReel(),
  warcrown: () => warCrowning(),
  // Keep the curtain or results open until the saved fight has loaded and passed verification.
  warfinal: () => { const pw = prevWar(); if (!pw || pw.practice) return; const d = prevWarFinalKey(pw); if (!d) { toast("Battle recordings are only kept for 10 days."); return; } watchPrevBattle(d, "play"); },
  warfinalreel: () => { const pw = prevWar(); if (!pw || pw.practice) return; const d = prevWarFinalKey(pw); if (!d) { toast("Battle recordings are only kept for 10 days."); return; } watchPrevBattle(d, "reel"); },
  warfinalrep: () => { const pw = prevWar(); if (!pw || pw.practice) return; const d = Object.keys(pw.battles || {}).sort().pop(); if (!d) { sheet = { type: "warend" }; return; } sheet = { type: "report", id: d, warEnd: true }; },
  sharewar: () => { if (typeof shareWar === "function") shareWar(); },
  practiceagain: () => { if (prevWar()?.practice) { sheet = { type: "warend", confirm: true }; A.newgame(); } },
});

// Battle flow: muster screen, hero pick, starting and leaving a battle

// ================= battle replay =================
let mode = "plan", replay = null, lastMs = 0;

// ----- the muster screen shown before each battle: banners, heroes, alliances made and broken, and last round's betrayals -----
// who reached out, who walked away and who stabbed you in the back, for the post-battle report
function diplomacyReport(plans, persist, hl, me) {
  const by = Object.fromEntries(plans.map(q => [q.pid, q])), mine = by[me]; if (!mine) return null;
  const offers = plans.filter(q => q.pid !== me && q.offers && q.offers[me] && (mine.replies || {})[q.pid]).map(q => ({ pid: q.pid, gold: q.offers[me].gold || 0, accepted: (mine.pacts || []).includes(q.pid) }));
  const old = (persist || []).map(s => (Array.isArray(s) ? s : s.split("|"))).filter(([a, b]) => a === me || b === me).map(([a, b]) => (a === me ? b : a));
  const broke = old.filter(o => by[o] && by[o].leftAlliance && !(mine.pacts || []).includes(o)).map(pid => ({ pid }));
  return { offers, broke, bets: (hl || []).filter(h => h.kind === "betray" && (h.other === me || (h.victims && h.victims.includes(me)))).map(h => ({ pid: h.pid, t: h.t, bmode: h.bmode || "base" })) };
}
const RAPIER_ICON = `<svg class="rap" viewBox="0 0 16 16" aria-label="Divine Rapier"><title>Divine Rapier</title><path d="M13.6 1.4 15 1l-.4 1.4-6.1 6.1-1.2-1.2z" fill="#ffd24a" stroke="#8a5a00" stroke-width=".7" stroke-linejoin="round"/><path d="M5.2 8.2l2.6 2.6-1 1-2.6-2.6z" fill="#e0a020" stroke="#8a5a00" stroke-width=".7"/><path d="M4.4 11.6 2 14l.2.2 2.4-2.4z" fill="#8a5a00" stroke="#8a5a00" stroke-width="1.2"/></svg>`;
function santaHasRapierNow() {
  if (typeof santaNow === "function" && !santaNow()) return false;
  if (typeof isLive === "function" && isLive() && typeof LIVE !== "undefined" && typeof wSantaHasRapier === "function" && typeof liveClock === "function") {
    const ck = liveClock();
    return wSantaHasRapier(LIVE, ck.week, ck.planDay);
  }
  return !!(typeof S !== "undefined" && S && S.santaRapier);
}
function centerRapiersNow() {
  if (typeof isLive === "function" && isLive() && typeof LIVE !== "undefined" && typeof wCenterRapiers === "function" && typeof liveClock === "function") {
    const ck = liveClock();
    return wCenterRapiers(LIVE, ck.week, ck.planDay);
  }
  return Math.max(0, (typeof S !== "undefined" && S && S.centerRapiers) || 0);
}
function introData(plans, persist, bets, names, final, santaRapier, centerRapiers, playerBounties, playerBountiesAdded) {
  const fin2 = !!final && plans.some(p => p.finV2); if (fin2) final = false; // finV2: day 7 pacts hold until one alliance is left
  const key = (a, b) => [a, b].sort().join("|"), byId = Object.fromEntries(plans.map(pl => [pl.pid, pl]));
  const cur = new Set(); plans.forEach(pl => (pl.pacts || []).forEach(o => cur.add(key(pl.pid, o))));
  const old = new Set((persist || []).map(s => (Array.isArray(s) ? key(s[0], s[1]) : s.split("|").sort().join("|"))).filter(k => k.split("|").every(id => byId[id])));
  const fresh = [...cur].filter(k => !old.has(k)), kept = [...cur].filter(k => old.has(k));
  const broken = [...old].filter(k => !cur.has(k)).map(k => { const [a, b] = k.split("|"), by = byId[a].leftAlliance ? a : byId[b].leftAlliance ? b : null; return { k, by, final: !!final, fin2 }; });
  // alliances sit together: each alliance's lords side by side (the biggest alliance first, yours first among equals), then the lords standing alone
  const par = {}, fnd = x => (par[x] == null || par[x] === x ? (par[x] = x) : (par[x] = fnd(par[x]))); [...cur].forEach(k => { const [a, b] = k.split("|"); par[fnd(a)] = fnd(b); });
  const grp = {}; plans.forEach(pl => (grp[fnd(pl.pid)] = grp[fnd(pl.pid)] || []).push(pl));
  const blocs = Object.values(grp).sort((a, b) => (b.length > 1) - (a.length > 1) || b.length - a.length || b.some(q => q.me) - a.some(q => q.me) || plans.indexOf(a[0]) - plans.indexOf(b[0]));
  const ordered = blocs.flatMap(g => g.slice().sort((a, b) => b.me - a.me || plans.indexOf(a) - plans.indexOf(b)));
  const planIds = plans.map(pl => pl.pid);
  const bounties = typeof cleanBountyMap === "function" ? cleanBountyMap(playerBounties, planIds) : {};
  const bountiesAdded = typeof cleanBountyMap === "function" ? cleanBountyMap(playerBountiesAdded, planIds) : {};
  const bountyEvents = Object.entries(bountiesAdded).map(([id, added]) => {
    const total = Math.max(added, bounties[id] || 0);
    return { pid: id, prev: Math.max(0, total - added), added, total };
  }).filter(e => e.added > 0 && e.total > 0).sort((a, b) => b.total - a.total || b.added - a.added);
  const betsByPid = Object.fromEntries(plans.map(pl => [pl.pid, pl.bets || {}]));
  const ranksByPid = Object.fromEntries(plans.map(pl => [pl.pid, pl.rank || 0]));
  const wagers = typeof publicBetsList === "function" ? publicBetsList(betsByPid, ranksByPid, planIds, undefined, bounties) : [];
  const rapiers = plans.filter(pl => (pl.items || []).includes("rapier")).map(pl => pl.pid);
  const sRap = santaRapier != null ? santaRapier : santaHasRapierNow();
  if (sRap && (typeof santaNow === "function" ? santaNow() : (typeof SANTA_BOSS !== "undefined" && SANTA_BOSS))) rapiers.push("neutral");
  const cRap = Math.max(0, Math.floor(centerRapiers != null ? centerRapiers : centerRapiersNow()));
  return { cards: ordered.map(pl => ({ pid: pl.pid, bloc: grp[fnd(pl.pid)].length > 1 ? fnd(pl.pid) : null, name: names[pid(pl)] || pl.name, color: pl.color, cls: pl.cls, level: pl.level, banner: pl.banner, tier: pl.castleTier || 1, me: !!pl.me })), fresh, kept, broken,
    mercs: plans.flatMap(pl => (pl.pieces || []).filter(pc => pc.merc && pc.bid > 0).map(pc => ({ pid: pl.pid, id: pc.merc, gold: pc.bid }))), auction: Object.entries(plans.mercs || {}).filter(([id]) => MERCS[id]).map(([id, h]) => ({ id, winner: h.pid, gold: h.gold, maxBid: h.maxBid ?? h.gold, min: h.min ?? MERCS[id].min, tied: !!h.tied, bids: (h.all && h.all.length ? h.all : [{ pid: h.pid, gold: h.gold }]).slice() })), bets: (bets || []).map(h => ({ pid: h.pid, other: h.other })), wagers, bounties, bountyEvents, final: !!final, fin2, names, rapiers, centerRapiers: cRap };
  function pid(pl) { return pl.pid; }
}

// ----- owner-only testing gates (UI layer, keeping js/config/* pure) -----
function isOwnerAccount() {
  return !!(typeof window !== "undefined" && window.DS && typeof DS.isOwner === "function" && DS.isOwner());
}
function selectableClasses() {
  if (isOwnerAccount()) return Object.keys(CLASSES);
  return typeof enabledClasses === "function" ? enabledClasses() : Object.keys(CLASSES);
}
function selectableModes() {
  if (typeof MODE_IDS === "undefined") return ["classic"];
  if (isOwnerAccount()) return MODE_IDS.slice();
  return typeof enabledModes === "function" ? enabledModes() : MODE_IDS.slice();
}
function selectableMapsForMode(modeId) {
  if (typeof mapsForMode !== "function") return ["classic"];
  if (isOwnerAccount()) return mapsForMode(modeId);
  return typeof enabledMapsForMode === "function" ? enabledMapsForMode(modeId) : mapsForMode(modeId);
}

// ----- hero selection screen -----
function showHeroPick(done) {
  const old = document.getElementById("heropick"); if (old) old.remove();
  const avail = selectableClasses();
  let pick = avail.includes(S.cls) ? S.cls : (avail[0] || "warrior"), pBi = 3, pI = 0; const el = document.createElement("div"); el.id = "heropick";
  const paint = () => {
    const v = CLASSES[pick], c = champBase(pick, true), ty = heroTypes();
    el.innerHTML = `<div class="hwrap"><h2>Choose your hero</h2><p class="hsub">They lead your army for the whole week and grow with every battle.</p>
      <div class="htabs" role="tablist">${avail.map(k => { const cl = CLASSES[k]; return `<button type="button" class="htab${pick === k ? " on" : ""}" data-k="${k}" role="tab" aria-selected="${pick === k}"><img alt="" src="${spriteURL("c-" + k)}"><span>${esc(cl.name)}</span></button>`; }).join("")}</div>
      <div class="hhero-bar">
        <img class="hhero-spr" alt="" src="${spriteURL("c-" + pick)}">
        <div class="ht">
          <b>${esc(v.name)} <em>· ${esc(v.role)}</em></b>
          <small>${esc(v.trait)}</small>
          <span class="hs">${IC.hp(c.hp)}${IC.atk(c.atk)}<span class="ic rng" title="Range"><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.2" fill="none" stroke="#3b4650" stroke-width="1"/><circle cx="6" cy="6" r="1.4" fill="#3b4650"/></svg><b>${c.range}</b></span><span class="htype">${esc(ATK_TYPES[ty[0]].name)} · ${esc(ARMOUR_TYPES[ty[1]])}</span></span>
        </div>
      </div>
      ${typeof previewTreeHTML === "function" ? previewTreeHTML(pick, pBi, pI) : ""}
      <button class="btn wax hgo" id="hgo" aria-label="Choose ${esc(v.name)}">Choose ${esc(v.name)}</button></div>`;
    el.querySelectorAll(".htab").forEach(b => b.addEventListener("click", () => { pick = b.dataset.k; pBi = 3; pI = 0; paint(); }));
    el.querySelectorAll("[data-pnode]").forEach(b => b.addEventListener("click", () => { const [bi, i] = b.dataset.pnode.split(".").map(Number); pBi = bi; pI = i; paint(); }));
    el.querySelector("#hgo").addEventListener("click", () => { if (pick !== S.cls) { if (isLive()) toast("Your hero is fixed for this war."); else A.cls(pick); } if (typeof inLobby === "function" && inLobby() && typeof curWarNo === "function") S.heroWar = curWarNo(); el.remove(); if (done) done(); render(); });
  };
  paint(); document.body.appendChild(el);
}
// Alliances as groups, biggest first (yours first among equals), each with its own colour from TEAM_COLS:
// the same colours name a team on the muster screen, council, and battlefield banners.
function allianceGroups(pairs, order, me, modeId) {
  const par = {}, f = x => (par[x] == null || par[x] === x ? (par[x] = x) : (par[x] = f(par[x])));
  pairs.forEach(k => { const [a, b] = Array.isArray(k) ? k : String(k).split("|"); par[f(a)] = f(b); });
  const g = {}; Object.keys(par).forEach(x => (g[f(x)] = g[f(x)] || []).push(x));
  const cols = typeof teamColsForMode === "function" ? teamColsForMode(modeId) : TEAM_COLS;
  return crestAnimals(Object.values(g).filter(m => m.length > 1).map(m => m.sort((a, b) => order.indexOf(a) - order.indexOf(b)))
    .sort((a, b) => b.length - a.length || (b.includes(me) - a.includes(me)) || order.indexOf(a[0]) - order.indexOf(b[0])).map((ids, i) => ({ ids, col: cols[i % cols.length], i })));
}
function replayTeams(R) { return R.teamGroups || (R.teamGroups = allianceGroups(R.pacts0 || [], R.order, R.me, R.modeId)); }
function showIntro(it, done) {
  const old = document.getElementById("intro"); if (old) old.remove();
  const el = document.createElement("div"); el.id = "intro";
  const nm = id => esc(it.names[id] || id), card = id => it.cards.find(c => c.pid === id);
  const traitors = new Set(it.bets.map(b => b.pid));
  const feed = []; let d = 2.4;
  const raps = it.rapiers;
  (it.bountyEvents || []).forEach(b => feed.push(`<li class="fresh" style="--d:${(d += .35).toFixed(2)}">🎯 A <b>${b.total}g</b> wanted bounty${b.prev > 0 ? ` (+${b.added}g raised)` : ""} is pinned on <b>${nm(b.pid)}</b>'s keep.</li>`));
  raps.forEach(rid => feed.push(`<li class="fresh" style="--d:${(d += .35).toFixed(2)}">⚔ <b>${rid === "neutral" ? "Santa" : nm(rid)}</b> carries the Divine Rapier. Slay them and it can be yours.</li>`));
  if (it.centerRapiers > 0) feed.push(`<li class="fresh" style="--d:${(d += .35).toFixed(2)}">⚔ <b>${it.centerRapiers === 1 ? "A Divine Rapier stands" : `${it.centerRapiers} Divine Rapiers stand`}</b> sealed in stone at the centre of the Hill. Claim the Hill (30s) to wield ${it.centerRapiers === 1 ? "it" : "one"}.</li>`);
  // One move per departing lord, even when a trio loses two links.
  // Compare battle lineups only. Private offers and short-lived pacts stay private.
  const movers = [...new Set(it.broken.map(x => x.by).filter(Boolean))];
  const moves = movers.map((id, i) => {
    const lord = card(id);
    const mates = keys => keys.map(k => k.split("|")).filter(pair => pair.includes(id)).map(pair => pair.find(x => x !== id));
    const before = mates(it.broken.filter(x => x.by === id).map(x => x.k));
    const after = mates([...it.fresh, ...it.kept]);
    return `<div class="imove" style="--delay:${.25 + .18 * i}s">
      <div class="itraveller"><img alt="" src="${spriteURL("c-" + lord.cls, lord.color)}"><b>${nm(id)}</b></div>
      <div class="iroute"><span>Left ${before.map(nm).join(" &amp; ")}</span><b aria-hidden="true">→</b>
        <span>${after.length ? "Joined " + after.map(nm).join(" &amp; ") : "Fights alone"}</span></div>
    </div>`;
  }).join("");
  it.fresh.filter(k => !k.split("|").some(id => movers.includes(id))).forEach(k => { const [a, b] = k.split("|"); feed.push(`<li class="fresh" style="--d:${(d += .35).toFixed(2)}">✦ <b>${nm(a)}</b> and <b>${nm(b)}</b> have formed an alliance.</li>`); });
  it.broken.filter(x => !x.by).forEach(x => { const [a, b] = x.k.split("|"); feed.push(`<li class="broke" style="--d:${(d += .35).toFixed(2)}"><b>${nm(a)}</b> and <b>${nm(b)}</b> are no longer allies.</li>`); });
  it.bets.forEach(b => feed.push(`<li class="bet" style="--d:${(d += .35).toFixed(2)}">🗡 Last battle, <b>${nm(b.pid)}</b> betrayed <b>${nm(b.other)}</b> and ${b.bmode === "hero" ? "backstabbed their hero" : "blew up their keep"}.</li>`));
  if (it.kept.length) feed.push(`<li style="--d:${(d += .35).toFixed(2)}">${it.kept.length === 1 ? "One pact" : it.kept.length + " pacts"} held from yesterday.</li>`);
  // design C: each alliance is a side with its own colour and header, then the lone lords
  const introModeId = typeof currentWarModeId === "function" ? currentWarModeId() : "classic";
  const isFixedTeamMode = !!(typeof modeDef === "function" && modeDef(introModeId)?.fixedTeams);
  const pids = it.cards.map(c => c.pid), meId = (it.cards.find(c => c.me) || {}).pid, pairsNow = [...it.kept, ...it.fresh], groups = allianceGroups(pairsNow, pids, meId, introModeId), inGroup = new Set(groups.flatMap(g => g.ids));
  const cardTags = pid => {
    const tags = typeof lordTagsHTML === "function"
      ? (traitors.has(pid)
        ? lordTagsHTML(pid, { noTraitor: true }) + `<span class="lordtag traitor" title="Branded a traitor for the rest of this war">TRAITOR</span>`
        : lordTagsHTML(pid))
      : (traitors.has(pid) ? `<span class="lordtag traitor" title="Branded a traitor for the rest of this war">TRAITOR</span>` : "");
    return tags ? `<span class="itags">${tags}</span>` : "";
  };
  const btyBadge = pid => {
    const tot = (it.bounties && it.bounties[pid]) || 0;
    const ev = (it.bountyEvents || []).find(b => b.pid === pid);
    if (!tot && !ev) return "";
    const initVal = ev ? ev.prev : tot;
    return `<span class="wbadge${initVal > 0 ? "" : " hid"}" data-bpid="${esc(pid)}" title="Wanted castle bounty: ${tot}g"><i class="wpin" aria-hidden="true"></i>🎯 <b>${initVal > 0 ? initVal : tot}g</b></span>`;
  };
  let ci = 0; const cardHTML = c => `<div class="icard${c.me ? " me" : ""}" data-pid="${c.pid}" style="--c:${c.color};--i:${ci++}"><img class="bn" alt="" src="${bannerURL(c.banner, c.color, 34, 46)}"><div class="tx"><b><span class="nmx">${esc(c.name)}</span>${raps.includes(c.pid) ? RAPIER_ICON : ""}</b><small>${esc(clsName(c.cls))} · Lv ${c.level}</small></div><div class="hw"><img class="hr" alt="" src="${spriteURL("c-" + c.cls, c.color)}"></div>${cardTags(c.pid)}${btyBadge(c.pid)}</div>`;
  const side = (title, note, col, list, crest) => `<div class="iside" style="--sc:${col}"><div class="ihd">${crest || ""}<b>${title}</b><small>${note}</small></div><div class="ibody">${list.map(cardHTML).join("")}${list.length % 2 ? `<div class="iempty" aria-hidden="true"></div>` : ""}</div></div>`;
  const sideHTML = groups.map(g => { const own = pairsNow.filter(k => k.split("|").every(x => g.ids.includes(x))), nf = own.filter(k => it.fresh.includes(k)).length, age = nf === own.length ? "new today" : nf ? "grew today" : "held from yesterday", first = card(g.ids[0]);
    const heading = allianceTitle(first ? first.name : "a lord");
    return side(esc(heading), `${g.ids.includes(meId) ? "Your alliance · " : ""}${g.ids.length} lords · ${age}`, g.col, g.ids.map(card).filter(Boolean), crestSVG([g.col], g.animal, 26, null, true)); });
  const lone = it.cards.filter(c => !inGroup.has(c.pid)), wolf = groups.length && lone.length === 1;
  if (lone.length) sideHTML.push(side(wolf ? "Lone wolf" : "Lone lords", wolf ? `alone against ${inGroup.size} allied lords` : `${lone.length} lord${lone.length === 1 ? "" : "s"} · every one for themselves`, "#7a6338", lone));
  const sides = sideHTML.join(`<div class="ivs">VS</div>`), mine = groups.find(g => g.ids.includes(meId));
  const sumLine = mine ? `You are allied with ${mine.ids.filter(x => x !== meId).map(nm).join(" and ")}.` : groups.length ? "You have no allies today." : "No alliances stand today.";
  el.innerHTML = `<div class="iwrap"><h2>The houses gather</h2><p class="isub">${isFixedTeamMode && (it.fin2 || it.final) ? "The final day. Fixed teams fight together to the end for the crown." : it.fin2 ? "The final day. Alliances hold until only one is left standing, then it breaks: only one banner will win the war." : it.final ? "The final day. Every alliance is void and only one banner will stand." : "Day " + DAY_FOR_INTRO + " of the war. Here is who stands where."}</p>
    <p class="isum">${sumLine}</p>
    ${moves}
    <div class="igrid" id="igrid"><svg class="ilines" id="ilines"></svg>${sides}</div>
    ${(it.auction || []).length ? `<div class="auc" id="auc"></div>` : ""}
    ${feed.length ? `<ul class="feed">${feed.join("")}</ul>` : moves ? "" : `<p class="none">No alliances stand this round. It's every lord for themselves.</p>`}
    <button class="btn wax go" id="igo">${raps.length || it.centerRapiers ? "Divine Rapier →" : it.wagers && it.wagers.length ? "To the Tavern Book →" : "To battle →"}</button></div>`;
  document.body.appendChild(el);
  const finish = () => { document.querySelectorAll(".wpfx-stage").forEach(n => n.remove()); el.remove(); done(); }; el.querySelector("#igo").addEventListener("click", finish);
  requestAnimationFrame(() => {
    if (!el.isConnected) return;
    const grid = el.querySelector("#igrid");
    const fly = m => marchMercs(el, grid, m); // returns how long the march takes, in ms
    (async () => {
      const hadAuc = !!(it.auction && it.auction.length);
      await runAuction(el, it, nm, card, fly);
      if (!el.isConnected) return;
      await runBountyPosters(el, it, nm, card, hadAuc);
    })();
  });
}
// a won mercenary group sends its lead sprite marching out of the auction panel, name tag beside it, to become a small icon on its new lord's hero
const mercTagText = mm => `⚔ ${esc(mm.name)}${mm.units.length > 1 ? " ×" + mm.units.length : ""}`;
function mercStack(mm, color, cls) { // the group's lead sprite with its name directly under it
  const lead = mm.units[0], sp = spr(lead);
  return `<div class="mstk ${cls || ""}"><img alt="" data-t="${lead}" src="${mercPoseURL(lead, color, "")}" style="width:${sp.width * 1.5}px;height:${sp.height * 1.5}px"><span class="mtag">${mercTagText(mm)}</span></div>`;
}
function marchMercs(el, grid, m) {
  const cardEl = el.querySelector(`.icard[data-pid="${m.pid}"]`), mm = MERCS[m.id]; if (!cardEl || !mm) return 0;
  const color = cardEl.style.getPropertyValue("--c") || MY_COLOR, calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // it lands as a small icon on the hero's corner, so no card changes size: the target is known at once
  const hw = cardEl.querySelector(".hw") || cardEl; hw.insertAdjacentHTML("beforeend", `<img class="mbadge hid" alt="${esc(mm.name)}" title="${esc(mm.name)}" src="${mercPoseURL(mm.units[0], color, "")}">`); const stack = hw.lastElementChild;
  const g = grid.getBoundingClientRect(), pr = stack.getBoundingClientRect(), tx = pr.left - g.left, ty = pr.top - g.top;
  const done = () => { stack.classList.remove("hid"); cardEl.classList.remove("hired"); void cardEl.offsetWidth; cardEl.classList.add("hired"); };
  if (calm) { done(); return 0; }
  const from = el.querySelector("#auc .asp"), fr = from ? from.getBoundingClientRect() : null, sx = fr ? fr.left - g.left : g.width / 2, sy = fr ? fr.top - g.top : ty - 80;
  grid.insertAdjacentHTML("beforeend", mercStack(mm, color, "mmarch")); const ov = grid.lastElementChild; ov.style.left = sx + "px"; ov.style.top = sy + "px"; ov.classList.toggle("flip", tx < sx - 4);
  const im = ov.querySelector("img"), dist = Math.hypot(tx - sx, ty - sy), ms = Math.max(1200, Math.min(2400, dist * 7)); let tick = 0;
  const step = setInterval(() => { if (!ov.isConnected) return clearInterval(step); im.src = mercPoseURL(im.dataset.t, color, "w" + (++tick & 3)); }, 130);
  const run = ov.animate([{ transform: "translate(0,0) scale(.6)", opacity: 0 }, { transform: "translate(0,0) scale(1)", opacity: 1, offset: .08 }, { transform: `translate(${tx - sx}px, ${ty - sy}px) scale(1)`, opacity: 1 }], { duration: ms, delay: 650, easing: "linear", fill: "both" });
  const end = () => { clearInterval(step); ov.remove(); if (stack.isConnected) done(); };
  run.onfinish = end; run.oncancel = end;
  return 650 + ms;
}
// Ascending proxy auction: shows minimum bid and all players in, then raises in pass-throughs until players drop out and the winner takes the band at the final price.
async function runAuction(el, it, nm, card, fly) {
  const box = el.querySelector("#auc"); if (!box || !(it.auction || []).length) return;
  const live = () => el.isConnected, wait = ms => new Promise(r => setTimeout(r, ms)), chip = id => { const c = card(id); return `<i class="dot" style="background:${c ? c.color : "#999"}"></i>`; };
  const step = typeof MERC_BID_STEP === "number" ? MERC_BID_STEP : 25;
  await wait(1400);
  for (const a of it.auction) {
    if (!live()) return;
    const mm = MERCS[a.id], sprites = [...new Set(mm.units)].map(t => `<img alt="" src="${spriteURL(t)}">`).join("");
    const min = a.min ?? mm.min, finalPrice = a.gold, bidders = a.bids.slice();
    box.classList.remove("out"); box.classList.add("show");
    box.innerHTML = `<div class="ahead"><div class="asp">${sprites}</div><div><b>${esc(mm.name)}</b><small>Min ${min}g · ${bidders.length} ${bidders.length > 1 ? "bidders in" : "bidder in"} · <span class="auc-cur">Bid: ${min}g</span></small></div></div><ul class="abids"></ul><div class="asold"></div>`;
    const ul = box.querySelector(".abids"), curEl = box.querySelector(".auc-cur");
    bidders.forEach(b => ul.insertAdjacentHTML("beforeend", `<li data-pid="${b.pid}">${chip(b.pid)}<span>${nm(b.pid)}</span><em>In · ${min}g</em></li>`));
    await wait(850);
    if (bidders.length > 1 && finalPrice > min) {
      // Build ascending price steps that hit dropout points and finalPrice cleanly
      const levels = [];
      let cur = min;
      while (cur < finalPrice) {
        const nextDrops = bidders.filter(b => b.gold >= cur && b.gold < finalPrice).map(b => b.gold + step);
        const nextStop = Math.min(finalPrice, ...nextDrops);
        const diff = nextStop - cur;
        const jump = diff > step * 5 ? Math.ceil(diff / 5 / step) * step : step;
        cur = Math.min(nextStop, cur + jump);
        if (!levels.length || levels[levels.length - 1] !== cur) levels.push(cur);
      }
      for (const price of levels) {
        if (!live()) return;
        curEl.textContent = `Bid: ${price}g`;
        let dropped = false;
        bidders.forEach(b => {
          const li = ul.querySelector(`li[data-pid="${b.pid}"]`); if (!li || li.classList.contains("dropped")) return;
          if (b.gold < price) {
            dropped = true; li.classList.add("dropped");
            li.querySelector("em").textContent = `Out (max ${b.gold}g)`;
          } else {
            li.querySelector("em").textContent = `In · ${price}g`;
          }
        });
        await wait(dropped ? 750 : 480);
      }
    }
    if (!live()) return;
    if (a.tied) {
      box.querySelector(".ahead").insertAdjacentHTML("afterend", `<div class="auc-quote">"I fight with the strongest!"</div>`);
      await wait(950);
      if (!live()) return;
    }
    curEl.textContent = `Sold: ${finalPrice}g`;
    bidders.forEach(b => {
      const li = ul.querySelector(`li[data-pid="${b.pid}"]`); if (!li) return;
      if (b.pid === a.winner) { li.classList.remove("dropped"); li.classList.add("top", "won"); li.querySelector("em").textContent = `Wins · ${finalPrice}g`; }
      else if (!li.classList.contains("dropped")) { li.classList.add("dropped"); li.querySelector("em").textContent = `Out (max ${b.gold}g)`; }
    });
    const ret = Math.max(0, (a.maxBid ?? finalPrice) - finalPrice);
    box.querySelector(".asold").innerHTML = `⚔ <b>${nm(a.winner)}</b> wins the ${esc(mm.name)} for ${finalPrice}g${ret ? ` (${ret}g returned)` : ""}`;
    box.classList.add("sold");
    const march = fly({ pid: a.winner, id: a.id }) || 0; await wait(1000); box.classList.add("out"); await wait(450); box.classList.remove("sold", "show"); await wait(Math.max(0, march - 1450) + 300);
  }
  box.remove();
}
// Pre-battle Wanted Poster pinning animation: only triggers when one or more bounties were newly added or raised for this battle.
async function runBountyPosters(el, it, nm, card, hadAuc) {
  const events = (it && it.bountyEvents) || [];
  if (!events.length) return;
  const live = () => el.isConnected;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const revealBadge = (cardEl, total) => {
    const badge = cardEl && cardEl.querySelector(".wbadge");
    if (!badge) return;
    badge.classList.remove("hid");
    const bEl = badge.querySelector("b");
    if (bEl) bEl.textContent = `${total}g`;
    badge.title = `Wanted castle bounty: ${total}g`;
  };
  if (calm) {
    events.forEach(ev => revealBadge(el.querySelector(`.icard[data-pid="${ev.pid}"]`), ev.total));
    return;
  }
  await wait(hadAuc ? 350 : 1050);
  if (!live()) return;
  document.querySelectorAll(".wpfx-stage").forEach(n => n.remove());
  const stage = document.createElement("div");
  stage.className = "wpfx-stage";
  document.body.appendChild(stage);
  try {
    for (const ev of events) {
      if (!live()) return;
      const c = card(ev.pid);
      const cardEl = el.querySelector(`.icard[data-pid="${ev.pid}"]`);
      if (!c || !cardEl) continue;
      const isRaised = ev.prev > 0;
      stage.classList.add("on");
      stage.innerHTML = `<article class="wpfx-poster">
        <span class="wpfx-pin" aria-hidden="true"></span>
        <div class="wpfx-frame">
          <div class="wpfx-head">WANTED</div>
          <div class="wpfx-sub">RAZE THE KEEP</div>
          <div class="wpfx-portrait">
            <img class="wpfx-ban" alt="" src="${bannerURL(c.banner, c.color, 56, 74)}">
            <img class="wpfx-hero" alt="" src="${spriteURL("c-" + c.cls, c.color)}">
          </div>
          <b class="wpfx-name">${nm(ev.pid)}</b>
          <small class="wpfx-cls">${esc(clsName(c.cls))} · Lv ${c.level}</small>
          <div class="wpfx-rew"><span>REWARD</span></div>
          <div class="wpfx-pot"><i class="coin"></i><span class="wpfx-amt">${ev.prev}g</span></div>
        </div>
        <div class="wpfx-stamp${isRaised ? " raised" : ""}">${isRaised ? `+${ev.added}g RAISED!` : "NEW BOUNTY"}</div>
      </article>`;
      const poster = stage.querySelector(".wpfx-poster");
      const amtEl = stage.querySelector(".wpfx-amt");
      try { MUSIC.sfx("stamp", .45); } catch (e) {}
      await wait(480);
      if (!live()) return;
      poster.classList.add("stamped");
      try { MUSIC.sfx("stamp", .65); } catch (e) {}
      await new Promise(resolve => {
        const t0 = performance.now(), dur = 640;
        (function tick(t) {
          if (!live()) { resolve(); return; }
          const k = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
          const val = Math.round(ev.prev + (ev.total - ev.prev) * ease);
          if (amtEl) amtEl.textContent = `${val}g`;
          if (k < 1) requestAnimationFrame(tick);
          else resolve();
        })(t0);
      });
      if (!live()) return;
      await wait(380);
      if (!live()) return;
      // Ensure target card is visible before measuring landing coordinates
      try { cardEl.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
      await wait(140);
      if (!live()) return;
      const badgeEl = cardEl.querySelector(".wbadge") || cardEl;
      const pr = poster.getBoundingClientRect();
      const tr = badgeEl.getBoundingClientRect();
      const dx = (tr.left + tr.width / 2) - (pr.left + pr.width / 2);
      const dy = (tr.top + tr.height / 2) - (pr.top + pr.height / 2);
      stage.classList.remove("on");
      const anim = poster.animate([
        { transform: "translate(0, 0) scale(1) rotate(-1deg)", opacity: 1 },
        { transform: `translate(${(dx * .18).toFixed(1)}px, ${(dy * .18 - 18).toFixed(1)}px) scale(1.06) rotate(-5deg)`, opacity: 1, offset: .22 },
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(.18) rotate(4deg)`, opacity: .95, offset: .9 },
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(.14) rotate(0deg)`, opacity: 0 },
      ], { duration: 580, easing: "cubic-bezier(.25, .8, .25, 1)", fill: "forwards" });
      await new Promise(resolve => { anim.onfinish = resolve; anim.oncancel = resolve; });
      if (!live()) return;
      poster.remove();
      try { MUSIC.sfx("pin", .65); } catch (e) {}
      revealBadge(cardEl, ev.total);
      cardEl.classList.remove("pinned"); void cardEl.offsetWidth; cardEl.classList.add("pinned");
      const pop = document.createElement("span");
      pop.className = "wpop";
      pop.textContent = isRaised ? `+${ev.added}g WANTED` : `WANTED · ${ev.total}g`;
      cardEl.appendChild(pop);
      setTimeout(() => pop.remove(), 1150);
      await wait(340);
    }
  } finally {
    stage.remove();
  }
}
// Dedicated pre-battle Tavern Book screen: shows the leaderboard with growing stacks of gold coins piled beside backed lords
function coinStackHTML(gold, kind, maxGold, cap = 8) {
  const n = Math.max(1, Math.min(cap, Math.round((gold / Math.max(25, maxGold || 100)) * cap)));
  const coins = Array.from({ length: n }, (_, i) => `<i class="tv-coin ${kind}" style="--ci:${i}"></i>`).join("");
  return `<span class="tv-pile ${kind}" title="${gold}g">${coins}</span>`;
}
function rapierIntroAnim(it, done) {
  const raps = it.rapiers, cRap = it.centerRapiers || 0;
  if (!raps.length && !cRap) { done(); return; }
  const old = document.querySelector(".rapfx"); if (old) old.remove();
  const holders = raps.map(id => id === "neutral" ? { pid: "neutral", name: "Santa", color: "#d62828", santa: true } : (it.cards || []).find(c => c.pid === id)).filter(Boolean);
  if (cRap > 0) holders.push({ pid: "center", name: "Centre of the Map", color: "#ffd34d", center: true, count: cRap });
  if (!holders.length) { done(); return; }
  const nm = c => esc(c.santa ? "Santa" : c.center ? "Centre of the Map" : (it.names && it.names[c.pid]) || c.name || c.pid);
  const onlyCenter = holders.length === 1 && holders[0].center;
  const title = onlyCenter
    ? (cRap === 1 ? "A Divine Rapier awaits in the Stone" : `${cRap} Divine Rapiers await in the Stone`)
    : holders.length === 1 ? `${nm(holders[0])} holds the Divine Rapier` : `${holders.map(nm).join(" & ")} hold the Divine Rapier`;
  const subText = onlyCenter
    ? "It rises from the stone as the Hill timer progresses — the first lord to claim the full 30s is granted it. <b>Claim the Hill.</b>"
    : "It drops upon death and can be picked up by any hero. <b>Make it yours.</b>";
  const swordSrc = typeof itemURL === "function" ? itemURL("rapier") : "items/rapier.webp";
  const nextLabel = it.wagers && it.wagers.length ? "To the Tavern Book →" : "To battle →";
  const el = document.createElement("div"); el.className = "rapfx";
  el.innerHTML = `<div class="rapfx-stage">
    <div class="rapfx-eyebrow">LEGENDARY WEAPON ON THE FIELD</div>
    <div class="rapfx-hero">
      <div class="rapfx-rays" aria-hidden="true"></div>
      <img class="rapfx-giant" alt="Divine Rapier" src="${swordSrc}">
    </div>
    <div class="rapfx-title">${title}</div>
    <p class="rapfx-sub">${subText}</p>
    <div class="rapfx-holders">${holders.map(c => `<div class="rapfx-card" style="--rc:${c.color}">
      ${c.santa || c.center ? "" : `<img class="bmini" alt="" src="${bannerURL(c.banner, c.color, 34, 46)}">`}
      <img class="rapfx-spr" alt="" src="${c.santa ? spriteURL("santa", "#d62828") : c.center ? swordSrc : spriteURL("c-" + c.cls, c.color)}">
      <span class="rapfx-nm"><b>${nm(c)}</b><small>${c.santa ? "Neutral Boss · Centre Hill" : c.center ? (c.count > 1 ? `${c.count} sealed in stone · Claim Hill (30s)` : "Sealed in stone · Claim Hill (30s)") : `${esc(clsName(c.cls))} · Lv ${c.level}`}</small></span>
      <span class="rapfx-badge"><img alt="" src="${swordSrc}"><em>+100 ATK</em></span>
    </div>`).join("")}</div>
    <button class="btn wax rapfx-go" id="rapgo">${nextLabel}</button>
  </div>`;
  document.body.appendChild(el);
  const fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true; const timers = [];
  const finish = () => { if (!alive) return; alive = false; timers.forEach(clearTimeout); el.remove(); done(); };
  el.querySelector("#rapgo").addEventListener("click", finish);
  if (fast) { el.classList.add("settled"); return; }
  requestAnimationFrame(() => { el.classList.add("sweep"); });
  timers.push(setTimeout(() => { if (!alive) return; el.classList.add("settled"); try { MUSIC.sfx("win", .45); } catch (e) {} }, 1050));
}
function tavernWagersAnim(it, done) {
  const wagers = (it && it.wagers) || [];
  if (!wagers.length) { done(); return; }
  const old = document.querySelector(".tvfx"); if (old) old.remove();
  const nm = id => esc((it.names && it.names[id]) || ((it.cards || []).find(c => c.pid === id) || {}).name || id);
  const byTarget = {};
  wagers.forEach(w => { (byTarget[w.target] = byTarget[w.target] || []).push(w); });
  const pot = wagers.reduce((s, w) => s + (w.stake || 0), 0);
  const maxTargetGold = Math.max(100, ...Object.values(byTarget).map(list => list.reduce((s, w) => s + w.stake, 0)));
  const allRows = (it.cards || []).map((c, idx) => {
    const ws = byTarget[c.pid] || [];
    const total = ws.reduce((s, w) => s + w.stake, 0);
    const hasWin = ws.some(w => w.market === "winner"), hasOut = ws.some(w => w.market === "firstout");
    return { c, idx, ws, total, hasWin, hasOut };
  });
  const backedRows = allRows.filter(r => r.total > 0).sort((a, b) => b.total - a.total || a.idx - b.idx);
  const unbackedNames = allRows.filter(r => !r.total).map(r => esc(r.c.name));

  const el = document.createElement("div"); el.className = "tvfx";
  el.innerHTML = `<div class="tvbox">
    <div class="tvfx-eyebrow">PRE-BATTLE WAGERS</div>
    <div class="tvfx-t">The Tavern Book</div>
    <div class="tvfx-s">${wagers.length} wager${wagers.length === 1 ? "" : "s"} · <b>${pot}g</b> in the pot</div>
    <div class="tvfx-leg"><span><i class="tv-dot win"></i>Day Winner</span><span><i class="tv-dot out"></i>First Knocked Out</span></div>
    <div class="tvfx-board">${backedRows.map((r, i) => {
      const kind = r.hasWin && !r.hasOut ? "win" : r.hasOut && !r.hasWin ? "out" : "mix";
      const slips = r.ws.map(w => `<span class="tv-chip ${w.market === "firstout" ? "out" : "win"}"><b>${nm(w.bettor)}</b> ${w.stake}g @ ${betOddsLabel(w.odds)} → <em>${w.payout}g</em></span>`).join("");
      return `<div class="tvfx-row backed" data-p="${esc(r.c.pid)}" style="--ri:${i}">
        <div class="tvfx-top">
          <img class="bmini" alt="" src="${bannerURL(r.c.banner, r.c.color, 30, 40)}">
          <span class="tvfx-nm"><b>${esc(r.c.name)}</b><small>${esc(clsName(r.c.cls))} · Lv ${r.c.level}</small></span>
          <span class="tvfx-stack">${coinStackHTML(r.total, kind, maxTargetGold)}<b class="tvfx-amt" data-to="${r.total}">0g</b></span>
        </div>
        <div class="tvfx-slips">${slips}</div>
      </div>`;
    }).join("")}</div>
    ${unbackedNames.length ? `<div class="tvfx-unbacked">No wagers on: ${unbackedNames.join(", ")}</div>` : ""}
    <button class="btn wax tvfx-go" id="tvwgo">Start Battle →</button>
  </div>`;
  document.body.appendChild(el);
  const fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true; const timers = [];
  const finish = () => { if (!alive) return; alive = false; timers.forEach(clearTimeout); el.remove(); done(); };
  el.querySelector("#tvwgo").addEventListener("click", finish);

  const backed = [...el.querySelectorAll(".tvfx-row.backed")];
  backed.forEach((row, idx) => {
    timers.push(setTimeout(() => {
      if (!alive) return;
      row.classList.add("show");
      try { MUSIC.sfx("click", .35); } catch (e) {}
      const amtEl = row.querySelector(".tvfx-amt"), target = +(amtEl && amtEl.dataset.to) || 0;
      if (!amtEl || !target) return;
      const t0 = performance.now(), D = fast ? 1 : 650;
      (function step(t) {
        if (!alive) return;
        const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
        amtEl.textContent = Math.round(target * e) + "g";
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }, fast ? 0 : 220 + idx * 320));
  });
}
let DAY_FOR_INTRO = 1, SAW_REPLAY = false;
function pracPactAge() {
  const norm = s => (Array.isArray(s) ? s : String(s).split("|")).slice().sort().join("|");
  const active = new Set((S.pairs || []).map(norm)), age = {};
  const hist = (S.allyLog || []).filter(e => e.day < DAY).slice().sort((a, b) => b.day - a.day);
  active.forEach(pair => {
    let n = 0;
    for (const h of hist) {
      const st = new Set((h.start || []).map(norm)), en = new Set((h.end || []).map(norm));
      if (st.has(pair) && en.has(pair)) n++;
      else break;
    }
    if (n > 0) age[pair] = n;
  });
  return age;
}
// Keep pre-fight inputs separate from the working plans that the simulation mutates.
// JSON serialisation also drops named array properties, so save those explicitly.
function practiceInputs() {
  const persist = (S.pHist?.["day" + (DAY - 1)]?.pairsEnd || S.pairs || []).slice(), board = practiceBoard(), plans = buildPlans();
  const modeId = typeof practiceModeId === "function" ? practiceModeId() : "classic";
  const mapId = typeof practiceMapId === "function" ? practiceMapId() : "classic";
  const mDef = typeof modeDef === "function" ? modeDef(modeId) : {};
  const pb = typeof activeBounties === "function" ? activeBounties() : {};
  const pba = typeof addedBounties === "function" ? addedBounties() : {};
  const opts = { N, ...(mapId !== "classic" ? { mapId } : {}), ...(modeId !== "classic" ? { modeId } : {}), ...(mDef.fixedTeams ? { fixedTeams: true } : {}), ...(mDef.climbBonus ? { climbBonus: true } : {}), finalDay: DAY === 7, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true,
    santa: typeof santaNow === "function" ? santaNow() : SANTA_BOSS, santaRapier: !!(S && S.santaRapier), centerRapiers: Math.max(0, (S && S.centerRapiers) || 0), ...(Object.keys(pb).length ? { playerBounties: pb } : {}), ...(Object.keys(pba).length ? { playerBountiesAdded: pba } : {}), dayNo: DAY,
    ranks: rankMap(board, plans.map(p => p.pid)), twist: pracTwist(), pactAge: pracPactAge() };
  const yesterday = S.pHist && S.pHist["day" + (DAY - 1)];
  return JSON.parse(JSON.stringify({ plans, board, opts, seed: 7919 * DAY + 101, persist,
    feuds: plans.feuds || [], notes: plans.notes || [], mercs: plans.mercs || {}, transfers: plans.transfers || [],
    betrayals: yesterday?.betrayals || [] }));
}
function practiceReport(b) {
  return b ? { ...b, plans: endOfDayBuilds(b) } : null;
}
function playPractice(inputs, saved) {
  const { plans, feuds, notes, mercs, opts } = JSON.parse(JSON.stringify(inputs));
  Object.assign(plans, { feuds, notes, mercs });
  const res = runBattle(plans, inputs.seed, opts);
  res.board = inputs.board;
  res.transfers = inputs.transfers;
  if (saved) {
    applySavedContracts(res, saved);
    return res;
  }
  const offers = { you: pracOffers() }, contracts = settleContracts(res, S.contract ? { you: S.contract } : {}, offers, opts.twist, DAY);
  applySavedContracts(res, { contracts, offers });
  const bs = settleBets(res, Object.fromEntries(plans.map(p => [p.pid, p.bets || {}])), opts.ranks, plans.map(p => p.pid), DAY, opts.playerBounties);
  res.wagers = bs.wagers;
  res.results.forEach(r => {
    const dg = bs.delta[r.pid] || 0;
    r.gold += dg;
    if (dg && res.goldBreak) res.goldBreak[r.pid] = { ...(res.goldBreak[r.pid] || {}), bets: ((res.goldBreak[r.pid] || {}).bets || 0) + dg };
  });
  S.allyLog = (S.allyLog || []).filter(e => e.day < DAY).concat([{ day: DAY,
    start: [...new Set(inputs.plans.flatMap(p => (p.pacts || []).map(o => [p.pid, o].sort().join("|"))))],
    end: res.pairsEnd.slice(), feuds: (res.feudsNew || []).slice(),
    by: Object.fromEntries(res.results.filter(r => r.treachery).map(r => [r.pid, r.treachery])),
    wolves: res.results.filter(r => r.lone).map(r => r.pid) }]);
  const report = { id: "practice", day: DAY, results: res.results, inputs, contracts, offers, pairsEnd: res.pairsEnd, feudsNew: res.feudsNew,
    gain: Object.fromEntries(Object.entries(res.lvl).map(([k, v]) => [k, v.gain])),
    xp: Object.fromEntries(Object.entries(res.lvl).map(([k, v]) => [k, v.xp])),
    gold: Object.fromEntries(res.results.map(r => [r.pid, r.gold])), goldBreak: res.goldBreak || {}, team: !!res.team,
    names: Object.fromEntries(inputs.plans.map(p => [p.pid, p.name])), ults: res.ultCast, ultTimes: res.ultTimes, awards: res.awards,
    wagers: bs.wagers, ...(res.bountiesClaimed && res.bountiesClaimed.length ? { bountiesClaimed: res.bountiesClaimed } : {}), trapsUsed: res.trapsUsed, blessed: !!inputs.plans[0].blessing, mercs, rapiers: res.rapiers,
    transfers: inputs.transfers, santaKill: res.santaKill || null,
    betrayals: res.hl.filter(h => h.kind === "betray").flatMap(h => (h.victims && h.victims.length ? h.victims : [h.other]).map(v => ({ pid: h.pid, other: v, bmode: h.bmode || "base" }))) };
  if (DAY === 1 || !S.pHist) S.pHist = {};
  S.pHist["day" + DAY] = report;
  LASTP = practiceReport(report);
  return res;
}
function startBattle(watch) {
  let res, plansUsed, persist, bets, finalDay = false, santaRap = undefined, centerRap = undefined, pb = undefined, pba = undefined;
  if (isLive()) { const ck = liveClock(), { N: size, mapId, modeId, fixedTeams, climbBonus, plans, final, twist, offers, picks, pactAge, santaRapier, centerRapiers, teamBounties } = liveBattlePlans(ck.planDay, { test: true }); pb = typeof activeBounties === "function" ? activeBounties() : {}; pba = typeof addedBounties === "function" ? addedBounties() : {}; res = runBattle(plans, daySeed(ck.planDay) + 1, { N: size, ...(mapId && mapId !== "classic" ? { mapId } : {}), ...(modeId && modeId !== "classic" ? { modeId } : {}), ...(fixedTeams ? { fixedTeams: true } : {}), ...(climbBonus ? { climbBonus: true } : {}), finalDay: final, santa: santaFor(ck.planDay), santaRapier, centerRapiers, ...(Object.keys(pb).length ? { playerBounties: pb } : {}), ...(teamBounties ? { teamBounties } : {}), dayNo: ck.dayNo, twist, pactAge }); res.contracts = settleContracts(res, picks, offers, twist, ck.dayNo); res.offers = offers; res.rehearsal = true; plansUsed = plans; persist = carriedPairs(ck.planDay); finalDay = final; bets = liveYesterdayBets(ck.planDay); santaRap = santaRapier; centerRap = centerRapiers; DAY_FOR_INTRO = ck.dayNo; }
  else {
    const saved = watch ? LASTP : null;
    if (watch && !saved) { toast("No practice battle to watch."); return; }
    const inputs = saved ? saved.inputs : practiceInputs();
    res = playPractice(inputs, saved);
    plansUsed = inputs.plans.slice(); plansUsed.mercs = inputs.mercs;
    persist = inputs.persist; bets = inputs.betrayals;
    finalDay = inputs.opts.finalDay; santaRap = inputs.opts.santaRapier; centerRap = inputs.opts.centerRapiers; pb = inputs.opts.playerBounties; pba = inputs.opts.playerBountiesAdded; DAY_FOR_INTRO = inputs.opts.dayNo;
  }
  res.names = Object.fromEntries(res.results.map(r => [r.pid, r.pid === res.me ? (isLive() ? MY_NAME : "You") : r.name]));
  replay = { res, time: 0, playing: false, speed: 1, done: false, logN: -1, auto: true };
  mode = "replay"; sheet = null; sel = null;
  flyTo(W / 2, W / 2, 0);
  render(); buildReplayUI();
  res.dip = diplomacyReport(plansUsed, persist, res.hl, res.me);
  if (watch?.cast) { jumpToUltimate(watch.cast); return; }
  if (watch === "reel") { startReel(false); return; }
  const intro = introData(plansUsed, persist, bets, res.names, finalDay, santaRap, centerRap, pb, pba);
  showIntro(intro, () => rapierIntroAnim(intro, () => tavernWagersAnim(intro, () => { if (replay) replay.playing = true; })));
}
// The saved time is a combat tick. The scrubber also includes slow motion.
function ultimateTimeLabel(seconds) {
  const ticks = Math.round(seconds * 10);
  return fmt(ticks / 10) + "." + ticks % 10;
}
function jumpToUltimate(pid) {
  if (!replay || replay.stream || LIVE.stream) return;
  const R = replay.res, time = R.ultTimes?.[pid];
  const index = R.meta.findIndex(m => m.kind === "champ" && m.pid === pid);
  if (!Number.isFinite(time) || index < 0) { open("results"); return; }
  sheet = null;
  Object.assign(replay, { time, vtime: replayVirtualTime(R, time), playing: true, speed: 1, done: false,
    sel: index, tip: null, follow: pid === R.me ? null : index, auto: true, camLock: null,
    camMode: null, castFocus: { index, time } });
  autoCam();
  updateReplayUI();
}
function watchReport(id, how) {
  reportBack = id;
  if (id === "practice") { withPrepNote(() => startBattle(how)); return; }
  try { localStorage.setItem(seenKey(), id); } catch (e) {}
  watchLiveBattle(id, how);
}
function liveYesterdayBets(dayKey) {
  const b = LIVE.battles[addDays(dayKey, -1)];
  return b && weekdayOf(dayKey) > 1 ? b.betrayals || [] : [];
}
function leaveBattle() {
  if (replay?.stream) return;
  const map = replay && replay.planningMap;
  SAW_REPLAY = true; mode = "plan"; replay = null; camTarget = null;
  ptrs.clear(); pinch = null; drag = null;
  document.getElementById("banner").hidden = true;
  if (WAR_VIEW) { endPrevView(); openWarEnd(); home(); return; }
  sheet = reportBack ? { type: "report", id: reportBack } : null;
  if (map) { restoreMap(map); liveChanged(); }
  else render();
  if (typeof resize === "function") resize(true);
  if (typeof home === "function") home();
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function lowerBound(arr, t) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t < t) lo = m + 1; else hi = m; } return lo; }
